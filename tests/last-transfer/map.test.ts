import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LINKS, SPOTS } from "../../src/map.ts";

test("the map has every station and exactly the track links in the timetable", () => {
  const feed = JSON.parse(readFileSync(new URL("../../public/data/bart-v72.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(SPOTS).sort(), Object.keys(feed.stations).sort());
  const real = new Set<string>();
  for (const t of Object.values<any>(feed.trips)) t.visits.forEach((v: any, i: number) => {
    const a = i && feed.platforms[t.visits[i - 1][1]], b = feed.platforms[v[1]];
    if (a && a !== b) real.add([a, b].sort().join("-"));
  });
  assert.deepEqual(LINKS.map(l => [...l].sort().join("-")).sort(), [...real].sort());
});
