import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { analyze, clock, type Feed, type Scenario } from "../../src/last-transfer/engine.ts";

const feed: Feed = JSON.parse(readFileSync(new URL("../../public/data/bart-v72.json", import.meta.url),"utf8"));
const publicCase: Scenario = JSON.parse(readFileSync(new URL("./macarthur.json", import.meta.url),"utf8"));

test("MacArthur delay from the first stop loses 30 ordered pairs; earlier services still count", () => {
  const r = analyze(feed, {...publicCase, late: {...publicCase.late, seq: 0}});
  assert.equal(r.lost.length,30);
  assert.deepEqual([...new Set(r.lost.map(k=>k.split(">")[0]))],["BAYF","HAYW","SANL"]);
  assert.deepEqual([r.leastHoldForTransfer,r.leastHoldForNetwork],[1,1]);
  assert.deepEqual(r.holds[0].rescued,r.lost);
  assert.deepEqual(r.holds[0].newLosses,[]);
});

test("a delay starting at MacArthur leaves an earlier interchange open", () => {
  const r = analyze(feed,publicCase);
  assert.equal(r.delayedTransfer.slackSeconds,-60);
  assert.equal(r.holds[0].namedTransfer.slackSeconds,0);
  assert.deepEqual([r.leastHoldForTransfer,r.leastHoldForNetwork],[1,0]);
});

test("station-pair query, equality, holiday substitution, and calendar limits", () => {
  const s: Scenario = {...publicCase,late:{...publicCase.late,seq:0,minutes:3},od:["HAYW","ROCK"]};
  const r=analyze(feed,s);
  assert.deepEqual([r.scheduledReachable,r.delayedReachable,r.delayedTransfer.slackSeconds],[1,1,0]);
  assert.throws(()=>analyze(feed,{...s,date:"2027-01-18"}),/Inactive/);
  assert.throws(()=>analyze(feed,{...s,date:"2026-12-25"}),/No timetable service/);
  assert.equal(clock("25:01:30"),90090);
  assert.throws(()=>clock("24:60"));
});

const mini: Feed = {
  sha256:"fixture",stations:{A:"A",B:"B",C:"C",D:"D",E:"E",F:"F"},platforms:{A:"A",B1:"B",B2:"B",C:"C",D:"D",E:"E",F:"F"},
  calendar:[{service_id:"w",start_date:"20270113",end_date:"20270113",wednesday:"1"}], exceptions:[],minima:{},
  trips:{
    late:{service:"w",route:"1",visits:[[0,"A",0,600],[1,"B1",660,660]]},
    held:{service:"w",route:"2",visits:[[0,"E",540,600],[1,"B2",660,720],[2,"C",780,780]]},
    onward:{service:"w",route:"3",visits:[[0,"C",780,780],[1,"D",840,840]]},
    early:{service:"w",route:"4",visits:[[0,"B2",650,650],[1,"F",720,720]]}
  }
};
const fixture: Scenario={date:"2027-01-13",earliest:"00:10",late:{trip:"late",seq:1,minutes:1},hold:{trip:"held",seq:1},
  transfer:{from:{trip:"late",seq:1},to:{trip:"held",seq:1}}};

test("rescuing a connection can break the last onward service", () => {
  const r=analyze(mini,fixture);
  assert.equal(r.leastHoldForTransfer,1);
  assert.equal(r.leastHoldForNetwork,null);
  assert.ok(r.holds[0].rescued.includes("A>C"));
  assert.ok(r.holds[0].newLosses.includes("E>D"));
  assert.ok(r.holds[0].newLosses.includes("B>D"));
  assert.ok(!r.holds[0].rescued.includes("A>D"));
});

test("a held departure retains its original arrival and later trips cannot enter as first boardings", () => {
  const changed=structuredClone(mini);
  changed.trips.early.visits[0]=[0,"B2",660,660];
  const s={...fixture,transfer:{from:{trip:"held",seq:1},to:{trip:"early",seq:0}}};
  assert.ok(analyze(changed,s).holds.every(h=>h.namedTransfer.arrival===660 && h.namedTransfer.makes));
  const unavailable=analyze(mini,{...fixture,earliest:"00:13",od:["B","C"]});
  assert.equal(unavailable.scheduledReachable,0);
  assert.ok(unavailable.holds.every(h=>h.reachable===0));
});

test("published higher walking time takes priority; limiting the hold range can leave no solution", () => {
  const r=analyze({...mini,minima:{"B1/B2":240}}, {...fixture,holds:[1,2]});
  assert.equal(r.delayedTransfer.walkSeconds,240);
  assert.equal(r.leastHoldForTransfer,null);
});

test("leaving and returning to the origin cannot unlock an ineligible first train",()=>{
  const f=structuredClone(mini);
  f.trips.early={service:"w",route:"4",visits:[[0,"A",590,590],[1,"F",800,800]]};
  f.trips.circle={service:"w",route:"5",visits:[[0,"A",600,600],[1,"C",610,610],[2,"A",620,620]]};
  const s:Scenario={...fixture,late:{trip:"early",seq:0,minutes:2},od:["A","F"]};
  assert.equal(analyze(f,s).delayedReachable,0);
});

test("two consecutive rows at the same station cannot start a journey back at the origin",()=>{
  const f=structuredClone(mini);
  f.trips.early={service:"w",route:"4",visits:[[0,"A",590,590],[1,"F",800,800]]};
  f.trips.dwell={service:"w",route:"5",visits:[[0,"A",600,600],[1,"A",610,610]]};
  const s:Scenario={...fixture,late:{trip:"early",seq:0,minutes:2},od:["A","F"],
    transfer:{from:{trip:"dwell",seq:1},to:{trip:"early",seq:0}}};
  const r=analyze(f,s);
  assert.equal(r.delayedReachable,0);
  assert.equal(r.delayedTransfer.arrival,610);
  assert.equal(r.delayedTransfer.makes,true);
});
