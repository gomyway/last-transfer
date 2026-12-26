// npm run case -- tests/last-transfer/macarthur.json : one case on the whole timetable, as JSON.
import { readFileSync } from "node:fs";
import { analyze } from "../src/last-transfer/engine.ts";

const file = process.argv[2];
if (!file) { console.error("Usage: npm run case -- case.json"); process.exit(1); }
const feed = JSON.parse(readFileSync(new URL("../public/data/bart-v72.json", import.meta.url), "utf8"));
console.log(JSON.stringify(analyze(feed, JSON.parse(readFileSync(file, "utf8"))), null, 2));
