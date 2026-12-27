// One event for a phone's calendar, with a reminder. Made in the browser; nothing is sent anywhere.
import { BART } from "./nets.ts";
import type { Margin } from "./rider.ts";

/** A timetable time as a moment. The timetable counts from 12 hours before noon, so it holds on nights when the clocks change. */
export function moment(date: string, s: number, zone = BART.zone): Date {
  const noon = Array.from({ length: 24 }, (_, h) => new Date(`${date}T${String(h).padStart(2, "0")}:00:00Z`)).find(d => new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", hourCycle: "h23" }).format(d) === "12")!;
  return new Date(noon.getTime() + (s - 43200) * 1000);
}
const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, "");
const safe = (s: string) => s.replace(/[\\;,]/g, "\\$&");
/** Calendar lines hold at most 75 bytes; a longer one goes on after a space. */
const fold = (s: string) => s.replace(/(.{70})(?=.)/g, "$1\r\n ");
export function calendar(date: string, m: Margin, from: string, to: string, ends: string, limit: string, made = new Date(), net = BART, home = true): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Last Transfer//EN", "BEGIN:VEVENT", `UID:${date}-${m.train.trip}-${m.train.seq}@last-transfer`, `DTSTAMP:${stamp(made)}`,
    `DTSTART:${stamp(moment(date, m.train.departs, net.zone))}`, `DTEND:${stamp(moment(date, m.arr, net.zone))}`, `SUMMARY:${safe(`Train${home ? " home" : ""}: ${from} to ${to}`)}`, `LOCATION:${safe(`${from} ${net.agency.replace("the ", "")} station`)}`,
    `DESCRIPTION:${safe(`Take the ${ends} train. It gets you ${limit}, if the other trains are on time. By the published timetable: check ${net.agency} before you leave.`)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT30M", `DESCRIPTION:${safe(`Your train${home ? " home" : ""} leaves ${from} in 30 minutes`)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].map(fold).join("\r\n");
}
