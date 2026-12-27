// Where a delay on the page comes from. Only a delay read from a live feed in this visit is called live.
import { Cap, type Net } from "./nets.ts";
import { clockTime } from "./timetable.ts";

export type Origin = { kind: "simulated" | "own" | "link" } | { kind: "live"; at: number };
export const SIMULATED: Origin = { kind: "simulated" };
export const inBrackets = (net: Net, o: Origin) => ({
  simulated: " (simulated delay)", own: " (the delay you set)", link: " (delay from a link, not live)", live: "at" in o ? ` (live from ${net.agency}, ${clockTime(o.at)})` : "",
})[o.kind];
export const asSentence = (net: Net, o: Origin) => ({
  simulated: "The delay is simulated.", own: "The delay was set by a rider for that night.", link: "The delay came with a link and is not live.", live: "at" in o ? `${Cap(net.live)} gave this delay at ${clockTime(o.at)}` : "",
})[o.kind];
