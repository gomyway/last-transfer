// node scripts/sealed.mjs SITE_FOLDER SITE_URL SEALED_FOLDER OUT: the sealed test, run with the engine inside the built site.
// Way 1: the analyze function of the built worker file, on the whole timetable of the same build.
// Way 2: the worker as the browser loads it from SITE_URL, on the evening timetable that visitors get.
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import puppeteer from "puppeteer-core";

const [folder, url, sealed, out] = process.argv.slice(2), sha = x => createHash("sha256").update(x).digest("hex");
const raw = f => readFileSync(join(sealed, f)), { scenarios } = JSON.parse(raw("scenarios.json")), answers = JSON.parse(raw("answers.json"));
const before = [sha(raw("scenarios.json")), sha(raw("answers.json"))];
const workerName = readdirSync(join(folder, "assets")).find(f => /^worker-.*\.js$/.test(f)), code = readFileSync(join(folder, "assets", workerName), "utf8");
const feedText = readFileSync(join(folder, "data/bart-v72.json")), feed = JSON.parse(feedText);

// The function that holds the engine's own delay message. Only an export line is added, in a temporary copy.
const at = code.indexOf("Delay must be 1"), name = [...code.slice(0, at).matchAll(/function ([\w$]+)\(/g)].at(-1)[1];
globalThis.self = {};
const copy = join(mkdtempSync(join(tmpdir(), "sealed-")), "worker.mjs");
writeFileSync(copy, `${code}\n;export { ${name} as analyze };\n`);
const { analyze } = await import(copy);

const seqAt = (trip, platform) => { const v = feed.trips[trip].visits.filter(x => x[1] === platform); if (v.length !== 1) throw Error(`${trip} calls at ${platform} ${v.length} times`); return { trip, seq: v[0][0] }; };
const input = s => ({
  date: s.service_date, earliest: s.earliest_boarding, late: { trip: s.late_trip.trip_id, seq: s.late_trip.stop_sequence, minutes: s.late_trip.delay_min },
  hold: { trip: s.held_trip.trip_id, seq: s.held_trip.stop_sequence },
  transfer: { from: seqAt(s.named_transfer.from_trip, s.named_transfer.from_stop_id), to: seqAt(s.named_transfer.to_trip, s.named_transfer.to_stop_id) },
  ...(s.query === "network" ? {} : { od: [s.query.origin, s.query.destination] }),
});
const pairs = l => l.map(p => p.split(">")).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1);
const shape = (id, r) => ({ id, baseline_pairs: r.scheduledReachable, lost: pairs(r.lost), least_hold_for_named_transfer: r.leastHoldForTransfer ?? "none",
  holds: Object.fromEntries(r.holds.map(h => [h.minutes, { rescued: pairs(h.rescued), newly_lost: pairs(h.newLosses) }])), least_hold_restoring_all_without_new_losses: r.leastHoldForNetwork ?? "none" });
const fields = a => [["baseline_pairs", a.baseline_pairs], ["lost", a.lost], ["least_hold_for_named_transfer", a.least_hold_for_named_transfer],
  ...[1, 2, 3, 4, 5].flatMap(h => [[`holds.${h}.rescued`, a.holds[h].rescued], [`holds.${h}.newly_lost`, a.holds[h].newly_lost]]),
  ["least_hold_restoring_all_without_new_losses", a.least_hold_restoring_all_without_new_losses]];
const brief = v => Array.isArray(v) ? { pairs: v.length, sha256: sha(JSON.stringify(v)) } : v;

const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] }), page = await browser.newPage();
await page.goto(url);
const inBrowser = c => page.evaluate((file, c) => new Promise((done, fail) => {
  const w = new Worker(file, { type: "module" }); w.onerror = e => fail(Error(e.message || "worker error"));
  w.onmessage = e => { if (e.data.error) fail(Error(e.data.error)); else if (e.data.answer) { w.terminate(); done(e.data.answer.result); } };
  w.postMessage({ id: 1, job: { kind: "solve", case: c } });
}), `/assets/${workerName}`, c);

const record = []; let browserFields = 0, browserPassed = 0;
for (const [i, s] of scenarios.entries()) {
  const c = input(s), want = answers[i]; if (want.id !== s.id) throw Error("order");
  const wanted = fields(want), got = fields(shape(s.id, analyze(feed, c)));
  // The page has no question for one named pair, so its browser run covers the scenarios on the whole network. The worker holds the
  // train where the change is made, so it applies only when the sealed input does the same.
  const usable = !c.od && c.hold.trip === c.transfer.to.trip && c.hold.seq === c.transfer.to.seq;
  const seen = usable ? fields(shape(s.id, await inBrowser({ date: c.date, earliest: c.earliest, late: c.late, connection: c.transfer }))) : null;
  for (const [n, [field, value]] of wanted.entries()) {
    const same = v => JSON.stringify(v) === JSON.stringify(value), row = { scenario: s.id, field, expected: brief(value), got: brief(got[n][1]), pass: same(got[n][1]) };
    if (seen) { browserFields++; row.in_browser = same(seen[n][1]); if (row.in_browser) browserPassed++; }
    record.push(row);
  }
}
// The second sealed test: the wait at MacArthur. Its answers come from the second route finder in tests/last-transfer/meet_route.py.
const own = f => readFileSync(new URL(`../tests/last-transfer/wait-test/${f}`, import.meta.url)), waitCases = JSON.parse(own("scenarios.json")).scenarios, waitAnswers = JSON.parse(own("answers.json"));
const line = l => [...l].sort().join(" "), flat = r => Object.fromEntries([["baseline_pairs", r.scheduledReachable], ["lost", line(r.lost)], ["trains_that_wait.0", r.waiting ?? {}], ["least_hold_for_named_transfer", r.leastHoldForTransfer],
  ["least_hold_restoring_all_without_new_losses", r.leastHoldForNetwork], ...r.holds.flatMap(h => [[`holds.${h.minutes}.rescued`, line(h.rescued)], [`holds.${h.minutes}.newly_lost`, line(h.newLosses)], [`trains_that_wait.${h.minutes}`, h.waiting ?? {}]])]);
const even = v => JSON.stringify(v && typeof v === "object" ? Object.entries(v).sort() : v);
const waitTest = { cases: waitAnswers.length, passed: 0, total: 0, in_browser_passed: 0, in_browser_total: 0, different: [], scenarios_sha256: sha(own("scenarios.json")), answers_sha256: sha(own("answers.json")) };
for (const { id, wait, fields: want } of waitAnswers) {
  const c = waitCases.find(x => x.id === id).case, got = flat(analyze(feed, { ...c, wait }));
  const usable = !c.od && c.hold.trip === c.transfer.to.trip && c.hold.seq === c.transfer.to.seq, seen = usable && flat(await inBrowser({ date: c.date, earliest: c.earliest, late: c.late, connection: c.transfer, wait }));
  for (const [k, v] of Object.entries(want)) {
    waitTest.total++; if (even(got[k]) === even(v)) waitTest.passed++; else waitTest.different.push(`${id} wait ${wait} ${k}`);
    if (seen) { waitTest.in_browser_total++; if (even(seen[k]) === even(v)) waitTest.in_browser_passed++; else waitTest.different.push(`${id} wait ${wait} ${k} in the browser`); }
  }
}
await browser.close();
if (before.join() !== [sha(raw("scenarios.json")), sha(raw("answers.json"))].join()) throw Error("the sealed files changed");
const passed = record.filter(r => r.pass).length;
const result = { at: new Date().toISOString(), scenarios: scenarios.length, sealed_passed: passed, sealed_total: record.length, in_browser_passed: browserPassed, in_browser_total: browserFields,
  worker_file: `assets/${workerName}`, worker_sha256: sha(code), timetable_sha256: sha(feedText), scenarios_sha256: before[0], answers_sha256: before[1], wait_test: waitTest,
  note: "Lists of station pairs are given as a count and the SHA-256 of the sorted list; the comparison was made on the full lists. in_browser is left out where the page's worker cannot be asked the sealed question.", record };
writeFileSync(out, JSON.stringify(result, null, 1) + "\n");
console.log(`sealed ${passed}/${record.length}; in the browser ${browserPassed}/${browserFields}; wait test ${waitTest.passed}/${waitTest.total}, in the browser ${waitTest.in_browser_passed}/${waitTest.in_browser_total}`);
process.exit(waitTest.passed === waitTest.total && waitTest.total === 1920 && waitTest.in_browser_passed === waitTest.in_browser_total && passed === 168 && record.length === 168 && browserPassed === browserFields ? 0 : 1);
