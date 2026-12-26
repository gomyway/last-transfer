// node scripts/live.mjs URL OUTDIR [SITE_FOLDER]: checks a served site, local or live: one real input at 390 and 1280 pixels,
// the error page, the headers, the console and the size of a visit. With SITE_FOLDER, every file must have the same bytes.
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import { glob, headerRules } from "./serve.mjs";

const url = process.argv[2].replace(/\/?$/, "/"), out = process.argv[3], folder = process.argv[4]; mkdirSync(out, { recursive: true });
const at = f => new URL("../" + f, import.meta.url), path = JSON.parse(readFileSync(at("tests/hosting/main-path.json"))), rules = headerRules(readFileSync(at("customHttp.yml"), "utf8"));
const checks = [], check = (name, ok, seen) => { checks.push({ name, ok: !!ok, ...(ok ? {} : { seen }) }); console.log(ok ? "ok  " : "FAIL", name, ok ? "" : seen); };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] }), visits = {};
const has = (p, s, t) => p.waitForFunction((s, t) => !document.querySelector("main.busy") && document.querySelector(s)?.textContent.includes(t), { timeout: 20000 }, s, t).then(() => true, () => false);
for (const width of [390, 1280]) {
  const context = await browser.createBrowserContext(), p = await context.newPage(), said = [], got = [], other = [];
  p.on("console", m => ["error", "warn"].includes(m.type()) && said.push(m.text())); p.on("pageerror", e => said.push(e.message));
  // Worker requests are not page responses, so sizes are added up from the files that were asked for.
  p.on("response", r => { if (!r.url().startsWith("data:")) got.push(new URL(r.url()).pathname); if (!r.url().startsWith(url) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) other.push(r.url()); if (r.status() >= 400) said.push(`${r.status()} ${r.url()}`); });
  await p.setViewport({ width, height: width === 390 ? 844 : 800, isMobile: width === 390, hasTouch: width === 390 });
  for (const s of path.steps) {
    if (s.do === "open") { await p.goto(url + s.path.slice(1), { waitUntil: "networkidle0" }); await p.waitForSelector("main:not(.busy) .outcome"); }
    else if (s.do === "click") { await p.waitForSelector("main:not(.busy) .outcome"); await p.click(s.selector); }
    else if (s.do === "select") await p.select(s.selector, s.value);
    else if (s.do === "set") await p.$eval(s.selector, (e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, s.value);
    else if (s.do === "expect") check(`${width}: ${s.say}`, await has(p, s.selector, s.text), await p.$eval(s.selector, e => e.textContent).catch(() => "nothing"));
    await new Promise(r => setTimeout(r, 400));
  }
  check(`${width}: no sideways scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.evaluate(() => scrollTo(0, 0)); await new Promise(r => setTimeout(r, 900)); await p.screenshot({ path: `${out}/main-${width}.png` });
  await p.click(".actions button"); check(`${width}: the whole timetable gives the same answer`, await has(p, ".actions span", "Same answer"), "no");
  check(`${width}: console is clean and nothing comes from another site`, !said.length && !other.length, [...said, ...other]);
  visits[width] = [...new Set(got)]; await context.close();
  const q = await browser.newPage(); await q.setViewport({ width, height: 800 }); const r = await q.goto(url + "no/such/page?x=1");
  check(`${width}: an unknown address answers 404 with the error page`, r.status() === 404 && await has(q, "h1", path.not_found_text), r.status());
  await q.screenshot({ path: `${out}/404-${width}.png` }); await q.click("a.primary"); check(`${width}: its link leads to the app`, await q.waitForSelector(".outcome").then(() => true, () => false)); await q.close();
}
const sizes = {};
if (folder) for (const f of readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile())) {
  const name = join(f.parentPath, f.name).slice(folder.replace(/\/$/, "").length), body = readFileSync(folder + name), r = await fetch(url + name.slice(1)), sent = Buffer.from(await r.arrayBuffer()); sizes[name] = body.length;
  if (name === "/customHttp.yml" && r.status !== 200) { check("customHttp.yml is not served", true); continue; }
  check(`same bytes: ${name}`, r.status === 200 && createHash("sha256").update(sent).digest("hex") === createHash("sha256").update(body).digest("hex"), r.status);
}
for (const f of ["/", "/no/such/page", "/data/bart-v72-evening.json", ...(folder ? Object.keys(sizes).filter(n => n.startsWith("/assets/")) : [])]) {
  const r = await fetch(url + f.slice(1)), wrong = [];
  for (const rule of rules) if (glob(rule.pattern).test(f)) for (const [k, v] of rule.headers) if ((r.status === 200 || k !== "Cache-Control") && r.headers.get(k) !== v) wrong.push(`${k}: ${r.headers.get(k)}`);
  check(`headers as in customHttp.yml: ${f}`, !wrong.length, wrong);
}
sizes["/"] = sizes["/index.html"];
const total = l => l.reduce((n, f) => n + (sizes[f] ?? 0), 0), worker = Object.keys(sizes).find(n => n.includes("/worker-"));
const answer = new Set([...visits[390].filter(f => f !== "/data/bart-v72.json"), worker]), bytes = folder ? { files: [...answer], first_answer: total([...answer]), with_whole_timetable: total([...answer, "/data/bart-v72.json"]) } : undefined;
const failed = checks.filter(c => !c.ok).length;
writeFileSync(`${out}/live.json`, JSON.stringify({ at: new Date().toISOString(), url, passed: checks.length - failed, failed, visit_bytes_uncompressed: bytes, checks }, null, 1) + "\n");
console.log(`${checks.length - failed} of ${checks.length} pass`, JSON.stringify(bytes)); await browser.close(); process.exit(failed ? 1 : 0);
