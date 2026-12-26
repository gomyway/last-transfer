// npm run cases    runs every late train and delay on four real nights and keeps inputs and outputs.
// npm run benefit  runs them again and prints the benefit number with its assumptions.
import { readFileSync, writeFileSync } from "node:fs";
import type { Feed } from "../src/last-transfer/engine.ts";
import { type Option, best, better, scenario, search, solve } from "../src/last-transfer/answer.ts";
import { anyChange, lastStation, lateTrips, name, stationAt } from "../src/last-transfer/timetable.ts";

const root = new URL("../", import.meta.url);
const feed: Feed = JSON.parse(readFileSync(new URL("public/data/bart-v72-evening.json", root), "utf8"));
const NIGHTS = ["2027-01-13", "2027-01-18", "2027-01-23", "2027-01-24"], earliest = "24:05", wait = Number(process.env.WAIT ?? 0); // WAIT=5 npm run benefit: the trains wait up to 5 minutes at MacArthur
const lines: string[] = [], errors: string[] = [], noHelp: string[] = [], partial: string[] = [];
const sum = { cases: 0, harmful: 0, all: 0, some: 0, trade: 0, none: 0, analyses: 0 };
// The rule of thumb: hold the connecting train just long enough for the late train to make the change.
// Each held train counts once per case, at the first station where the late train misses it and 1 to 5 minutes would fix that.
const rule = { holds: 0, bringNothingBack: 0, breakOtherPairs: 0, restoreEveryPair: 0, longerThanNeeded: 0 };
const started = performance.now();
for (const date of NIGHTS) for (const t of lateTrips(feed, date, earliest)) for (let minutes = 1; minutes <= 15; minutes++) {
  sum.cases++;
  const base = { date, earliest, late: { trip: t.id, seq: 0, minutes }, ...(wait ? { wait } : {}) };
  const label = `${date} ${name(feed, t.from)} to ${name(feed, t.to)}, trip ${t.id}, ${minutes} min late`;
  try {
    const alone = solve(feed, { ...base, connection: anyChange(feed, date, t.id) }); sum.analyses++;
    if (!alone.lost.length) { lines.push(JSON.stringify({ input: base, lost: 0 })); continue; }
    sum.harmful++;
    const options: Option[] = [];
    for (const s of search(feed, base)) { sum.analyses++; if (s.option) options.push(s.option); }
    options.sort(better);
    const pick = options[0];
    if (!pick) throw Error("no connecting train to hold");
    if (pick.result.lost.join() !== alone.lost.join()) throw Error("the lost pairs changed with the chosen connection");
    const b = pick.best; sum[b.kind as "all" | "some" | "trade" | "none"]++;
    if (b.kind === "none") noHelp.push(`${label}: ${alone.lost.length} lost`);
    else if (b.kind !== "all") partial.push(`${label}: ${b.rescued} of ${alone.lost.length} back, ${b.newLosses} newly lost`);
    const need = pick.result.leastHoldForTransfer, seen = new Set<string>();
    const inOrder = [...options].sort((x, y) => x.connection.from.seq - y.connection.from.seq);
    for (const { connection, result: r } of inOrder) {
      const n = r.leastHoldForTransfer, held = connection.to.trip;
      if (!n || seen.has(held)) continue; // 0: the change still works; null: more than 5 minutes needed
      seen.add(held); rule.holds++;
      const h = r.holds[n - 1];
      if (!h.rescued.length) rule.bringNothingBack++;
      if (h.newLosses.length) rule.breakOtherPairs++;
      if (h.rescued.length === r.lost.length && !h.newLosses.length) rule.restoreEveryPair++;
      if (r.leastHoldForNetwork && r.leastHoldForNetwork < n) rule.longerThanNeeded++;
    }
    lines.push(JSON.stringify({
      input: scenario({ ...base, connection: pick.connection }), lost: alone.lost,
      leastHoldForTransfer: need, leastHoldForNetwork: pick.result.leastHoldForNetwork,
      heldTrain: `${name(feed, lastStation(feed, pick.connection.to.trip))} train at ${name(feed, stationAt(feed, pick.connection.to))}`,
      holds: pick.result.holds.map(h => ({ minutes: h.minutes, rescued: h.rescued, newLosses: h.newLosses })), best: b, connectionsTried: options.length,
    }));
  } catch (e) { errors.push(`${label}: ${(e as Error).message}`); lines.push(JSON.stringify({ input: base, error: (e as Error).message })); }
}
const took = ((performance.now() - started) / 1000).toFixed(1);
const out = { nights: NIGHTS, cutoff: earliest, ...sum, rule, errors: errors.length };
const pct = (n: number, of: number) => `${Math.round((100 * n) / of)}%`;
const benefit = `Who: Dana, a made-up night controller, hears that a late-evening train is running behind and must decide whether to hold another train for it.

Benefit number: ${pct(rule.bringNothingBack, rule.holds)} of the holds Dana would order by rule of thumb bring back no station pair at all.
  ${rule.bringNothingBack} of ${rule.holds} holds. Last Transfer shows this before the train is held.
  ${rule.breakOtherPairs} of the ${rule.holds} (${pct(rule.breakOtherPairs, rule.holds)}) make other station pairs lose their last journey.
  ${rule.restoreEveryPair} of the ${rule.holds} (${pct(rule.restoreEveryPair, rule.holds)}) restore every lost pair.

What Last Transfer finds for the ${sum.harmful} late-train cases that lose station pairs:
  one hold restores every pair in ${sum.all} (${pct(sum.all, sum.harmful)}), part of them in ${sum.some + sum.trade} (${pct(sum.some + sum.trade, sum.harmful)}), none in ${sum.none} (${pct(sum.none, sum.harmful)}).

Assumptions:
  1. Rule of thumb: hold a connecting train just long enough (1 to 5 minutes) for the late train to make the change, one train at a time.
  2. Cases: four real service days (${NIGHTS.join(", ")}), every train still running at 12:05 a.m., 1 to 15 minutes late from its first stop. ${sum.cases} cases, each weighted the same. Real delays are not spread evenly.
  3. A connection is a change to another line that leaves within 20 minutes and works when both trains are on time.
  4. The published timetable only. The last trains wait up to ${wait} minutes for each other at MacArthur. BART says they meet there; we found no figure for the wait. Station pairs are counted, never riders.
`;
if (process.argv.includes("--benefit")) console.log(benefit);
else if (wait) throw Error("the kept cases are for a wait of 0");
else {
  writeFileSync(new URL("proof/cases/cases.jsonl", root), lines.join("\n") + "\n");
  writeFileSync(new URL("proof/cases/benefit.txt", root), benefit);
  writeFileSync(new URL("proof/cases/summary.json", root), JSON.stringify(out, null, 1) + "\n");
  writeFileSync(new URL("proof/cases/failing.md", root), `# Cases the app cannot fully solve

Of ${sum.harmful} late-train cases that lose station pairs, ${sum.all} are fully restored by one hold. The rest are listed here.

## Errors: ${errors.length}

${errors.map(x => "- " + x).join("\n") || "None."}

## No hold of 1 to 5 minutes helps: ${noHelp.length}

${noHelp.map(x => "- " + x).join("\n")}

## The best hold restores only some pairs: ${partial.length}

${partial.map(x => "- " + x).join("\n")}
`);
  console.log(out, `${took} s`);
}
