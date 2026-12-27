import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { solve } from "../../src/last-transfer/answer.ts";
import { analyze, type Feed, queued } from "../../src/last-transfer/engine.ts";
import { lateNow, mbtaUrl, nightIn, readBoard, readMbta, sameTrain } from "../../src/last-transfer/live.ts";
import { address, BART, fileFor, MBTA, NETS, toAddress } from "../../src/last-transfer/nets.ts";
import { type Answer, meets, run } from "../../src/last-transfer/protocol.ts";
import { margins, ride, safest } from "../../src/last-transfer/rider.ts";
import { anyChange, connections, isLastTrain, lateTrips, servicesOn } from "../../src/last-transfer/timetable.ts";
import { BOSTON_LINKS, drawing } from "../../src/map.ts";

const read = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8")), feedOf = (n: typeof BART, d: string): Feed => read(`../../public${fileFor(n, d)}`);
const boston = feedOf(MBTA, "2027-01-11"), bay = feedOf(BART, "2027-01-23");

test("Boston's map has every station and exactly the track links in the timetable", () => {
  assert.deepEqual(Object.keys(drawing(MBTA).spots).sort(), Object.keys(boston.stations).sort());
  const real = new Set<string>();
  for (const t of Object.values(boston.trips)) t.visits.slice(1).forEach((v, i) => real.add([boston.platforms[t.visits[i][1]], boston.platforms[v[1]]].sort().join(" ")));
  assert.deepEqual(BOSTON_LINKS.map(l => [...l].sort().join(" ")).sort(), [...real].sort());
});
test("every night a network says it covers has trains, and the first example is worth a hold", () => {
  for (const n of NETS) {
    for (let t = Date.parse(n.files[0].from + "T12:00:00Z"); t <= Date.parse(n.until + "T12:00:00Z"); t += 86400000) { const d = new Date(t).toISOString().slice(0, 10); assert.ok(servicesOn(cache(n, d), d).size && lateTrips(cache(n, d), d, "23:30").length > 10, `${n.id} ${d}`); }
    const r = solve(cache(n, n.example.date), n.example); assert.equal(meets(cache(n, n.example.date), n.example), true); assert.equal(r.leastHoldForNetwork, 3);
  }
});
const kept = new Map<string, Feed>(), cache = (n: typeof BART, d: string) => kept.get(fileFor(n, d)) ?? kept.set(fileFor(n, d), feedOf(n, d)).get(fileFor(n, d))!;
test("Boston's example: Mattapan to Harvard, the 12:12 a.m. is not the train to be on", () => {
  const r = ride(boston, MBTA.start)!, m = margins(boston, r);
  assert.equal(r.home, false); assert.equal(r.broken!.station, "place-asmnl");
  assert.deepEqual([safest(m)!.safe, m.at(-1)!.train.trip, m.at(-1)!.safe], [15, "79921528", 4]);
});
test("a train stays behind the late one ahead of it, where the timetable says so, and only there", () => {
  const on = servicesOn(boston, "2027-01-11"), trips = new Map(Object.entries(boston.trips).filter(([, t]) => on.has(t.service))), none = { trip: "", seq: 0, minutes: 0 };
  assert.equal(queued(boston, trips, none, none).size, 0); // the printed timetable itself moves nothing
  const push = queued(boston, trips, { trip: "79951543", seq: 1, minutes: 10 }, none); // 12:27 a.m. at Jackson Square; the next is the 12:34
  assert.equal(push.get("79951544")!.get(30), 27 * 60 + 600 + 120 - 34 * 60);
  assert.equal(queued({ ...boston, follow: undefined }, trips, { trip: "79951543", seq: 1, minutes: 10 }, none).size, 0);
});
test("the last train of a line is told apart by direction, though Boston gives both one name", () => {
  const last = lateTrips(boston, "2027-01-11", "24:00").filter(t => t.route === "Orange" && isLastTrain(boston, "2027-01-11", { trip: t.id, seq: boston.trips[t.id].visits[0][0] }));
  assert.deepEqual(last.map(t => t.to).sort(), ["place-forhl", "place-ogmnl"]);
});
test("two trains that only share a station are not shown as a change: the 'missed by 63 min' line", async () => {
  const date = "2027-01-24", late = { trip: lateTrips(bay, date, "23:30").find(t => t.from === "OAKL" && t.departs === 86400 + 900)!.id, seq: 0, minutes: 5 }, c = { date, earliest: "23:30", late, connection: anyChange(bay, date, late.trip) };
  const r = solve(bay, c); assert.equal(Math.round(r.delayedTransfer.slackSeconds / 60), -63); assert.equal(meets(bay, c), false);
  let a: Answer | undefined; await run({ id: 1, job: { kind: "solve", case: c, link: true } }, { feed: async () => bay, reply: x => { if ("answer" in x) a = x.answer; }, latest: () => 1, pause: async () => {}, now: () => 0 });
  assert.ok(a!.noConnection || a!.result.delayedTransfer.slackSeconds > -960);
});
test("no change the page can show is missed by more than the delay and the walk", () => {
  for (const [f, date] of [[bay, "2027-01-24"], [boston, "2027-01-11"]] as const) for (const t of lateTrips(f, date, "24:05")) { const late = { trip: t.id, seq: f.trips[t.id].visits[0][0] };
    for (const connection of connections(f, date, "24:05", late).slice(0, 12)) { const c = { date, earliest: "24:05", late: { ...late, minutes: 15 }, connection }; if (meets(f, c)) assert.ok(analyze(f, { ...c, hold: connection.to, transfer: connection, holds: [1] }).delayedTransfer.slackSeconds >= -900); } }
});
test("each network has its own zone and service day", () => {
  assert.deepEqual(nightIn(MBTA, new Date("2026-12-27T05:30:00Z")), { date: "2026-12-26", at: 24.5 * 3600 }); // 12:30 a.m. in Boston
  assert.deepEqual(nightIn(BART, new Date("2026-12-27T05:30:00Z")), { date: "2026-12-26", at: 21.5 * 3600 });
  assert.deepEqual(nightIn(MBTA, new Date("2027-07-02T04:15:00Z")).at, 24.25 * 3600);
});
test("an address names its network, and BART's old links stay as they were", () => {
  assert.deepEqual(address("#2027-01-23/24:05"), { net: BART, rest: "2027-01-23/24:05" }); assert.deepEqual(address("#boston"), { net: MBTA, rest: "" });
  assert.deepEqual(address(toAddress(MBTA, "ride/x")), { net: MBTA, rest: "ride/x" }); assert.equal(address("#bostonian/1").net, BART);
});
test("a reply the MBTA really sent is read with its own trip numbers, and an extra train has no delay", () => {
  const b = readMbta(read("./boards/dwnxg.json"), "Sun, 27 Dec 2026 02:55:46 GMT");
  assert.deepEqual(b.time, { date: "2026-12-26", at: 21 * 3600 + 55 * 60 + 46 }); assert.ok(b.trains.length > 20);
  assert.ok(b.trains.filter(x => x.trip!.startsWith("ADDED")).every(x => x.late === undefined)); assert.ok(b.trains.some(x => x.late! > 0) && b.trains.every(x => x.name));
  assert.equal(sameTrain(b, b.trains[0], [{ trip: b.trains[0].trip!, departs: 0, to: "" }])!.departs, 0);
  assert.throws(() => readMbta({ errors: [] }, "Sun, 27 Dec 2026 02:55:46 GMT")); assert.throws(() => readMbta({ data: [] }, null));
  assert.match(mbtaUrl("place-matt"), /^https:\/\/api-v3\.mbta\.com\/predictions\?filter\[stop\]=place-matt&/);
});
test("late trains now: by trip number in Boston, by last station and time at BART", () => {
  const at = { date: "2027-01-11", at: 87000 }, v = boston.trips["79921528"].visits; // 12:10 a.m., before the 12:12 leaves Mattapan
  const x = lateNow(boston, { time: at, trains: [{ to: "", name: "Ashmont", in: 9, late: 410, cancelled: false, trip: "79921528", station: "place-matt" }, { to: "", name: "?", in: 1, late: 60, cancelled: false, trip: "ADDED-1", station: "place-matt" }] }, "24:05");
  assert.deepEqual([x.seen, x.late[0].train.id, x.late[0].minutes, x.late[0].seq], [1, "79921528", 7, v[0][0]]);
  const board = read("./boards/COLS.json"), s = board.root.station[0], rich = s.etd.find((e: any) => e.abbreviation === "RICH"); Object.assign(board.root, { date: "01/24/2027", time: "12:29:00 AM PST" });
  s.etd = [{ ...rich, estimate: [{ ...rich.estimate[0], minutes: "11", delay: "420" }] }]; board.root.station = [s, { ...s, abbr: "FTVL", etd: [] }];
  const y = lateNow(bay, readBoard(board), "24:20"); assert.deepEqual([y.seen, y.late[0].train.id, y.late[0].minutes], [1, "2061280", 7]);
});
test("a track name the timetable does not know, as the MBTA uses at the ends of its lines, still counts as the first stop", () => {
  const id = "79921528", v = boston.trips[id].visits, first = boston.stations[boston.platforms[v[0][1]]], row = (station: string, late: number, wait: number) => ({ to: "", name: "", in: wait, late, cancelled: false, trip: id, station });
  const x = lateNow(boston, { time: { date: "2027-01-11", at: 87000 }, trains: [row(first + "-01", 60, 9), row(v[1][1], 107, 11)] }, "24:05");
  assert.deepEqual([x.seen, x.late[0].minutes, x.late[0].seq], [1, 1, v[0][0]]);
  const one = read("./boards/COLS.json"); one.root.station.length = 1; // BART's reply with one station: its rows name none
  assert.equal(lateNow(bay, readBoard(one), "24:05").seen, 0);
});
test("the page asks early for the timetable it starts with", () => {
  const early = readFileSync(new URL("../../public/start.js", import.meta.url), "utf8").match(/\/data\/[\w-]+\.json/g);
  assert.deepEqual(early, [MBTA, BART].map(n => fileFor(n, n.example.date)));
});
