import { MBTA, type Net } from "./last-transfer/nets.ts";

// Our own schematic drawings, one for each network. Positions are ours, in grid units; track links are checked against the timetable in a test.
export type Spot = [x: number, y: number, label: "r" | "l" | "t" | "b"];
export const SPOTS: Record<string, Spot> = {
  RICH: [5, 0, "l"], DELN: [5, 1, "l"], PLZA: [5, 2, "l"], NBRK: [5, 3, "l"], DBRK: [5, 4, "l"], ASHB: [5, 5, "l"], MCAR: [5, 6, "l"],
  ROCK: [6, 5, "r"], ORIN: [7, 4, "r"], LAFY: [8, 3, "r"], WCRK: [9, 2, "r"], PHIL: [10, 1, "r"], CONC: [11, 0, "l"],
  NCON: [12.4, 0, "t"], PITT: [13.8, 0, "b"], PCTR: [15.2, 0, "t"], ANTC: [16.6, 0, "b"],
  "19TH": [5, 7, "r"], "12TH": [5, 8, "r"], LAKE: [6, 9, "r"], FTVL: [7, 10, "r"], COLS: [8, 11, "r"], OAKL: [6.6, 11.6, "b"],
  SANL: [9, 12, "r"], BAYF: [10, 13, "l"], CAST: [11.8, 13, "b"], WDUB: [13.8, 13, "t"], DUBL: [15.8, 13, "t"],
  HAYW: [10, 14, "l"], SHAY: [10, 15, "l"], UCTY: [11, 16, "b"], FRMT: [12.4, 16, "t"], WARM: [13.8, 16, "b"], MLPT: [15.2, 16, "t"], BERY: [16.6, 16, "b"],
  WOAK: [4, 9, "l"], EMBR: [3, 10, "l"], MONT: [2, 11, "r"], POWL: [2, 11.8, "r"], CIVC: [2, 12.6, "r"], "16TH": [2, 13.4, "r"], "24TH": [2, 14.2, "r"],
  GLEN: [2, 15, "r"], BALB: [2, 15.8, "r"], DALY: [2, 16.6, "r"], COLM: [2, 17.4, "r"], SSAN: [2, 18.2, "r"], SBRN: [2, 19, "r"], SFIA: [3.2, 20, "r"], MLBR: [2, 20.8, "r"],
};
const chain = (s: string) => { const a = s.split(" "); return a.slice(1).map((b, i) => [a[i], b] as [string, string]); };
export const LINKS = [
  ...chain("RICH DELN PLZA NBRK DBRK ASHB MCAR 19TH 12TH LAKE FTVL COLS SANL BAYF HAYW SHAY UCTY FRMT WARM MLPT BERY"),
  ...chain("MCAR ROCK ORIN LAFY WCRK PHIL CONC NCON PITT PCTR ANTC"),
  ...chain("12TH WOAK EMBR MONT POWL CIVC 16TH 24TH GLEN BALB DALY COLM SSAN SBRN SFIA MLBR"),
  ...chain("LAKE WOAK"), ...chain("SBRN MLBR"), ...chain("COLS OAKL"), ...chain("BAYF CAST WDUB DUBL"),
];

const BOSTON: Record<string, Spot> = {
  "place-alfcl": [0, 3, "l"], "place-davis": [.8, 3.8, "l"], "place-portr": [1.6, 4.6, "l"], "place-harsq": [2.4, 5.4, "l"], "place-cntsq": [3.2, 6.2, "l"], "place-knncl": [4, 7, "l"], "place-chmnl": [5, 8, "l"], "place-pktrm": [6.4, 9, "l"],
  "place-dwnxg": [8, 10, "l"], "place-sstat": [9, 11, "r"], "place-brdwy": [9, 12, "r"], "place-andrw": [9, 13, "r"], "place-jfk": [9, 14, "r"],
  "place-shmnl": [8, 15, "l"], "place-fldcr": [8, 16, "l"], "place-smmnl": [8, 17, "l"], "place-asmnl": [8, 18, "r"],
  "place-cedgr": [7.2, 19.8, "b"], "place-butlr": [6, 19.8, "t"], "place-miltt": [4.8, 19.8, "b"], "place-cenav": [3.6, 19.8, "t"], "place-valrd": [2.4, 19.8, "b"], "place-capst": [1.2, 19.8, "t"], "place-matt": [0, 19.8, "b"],
  "place-nqncy": [10.4, 15, "r"], "place-wlsta": [11.4, 16, "r"], "place-qnctr": [12.4, 17, "r"], "place-qamnl": [13.4, 18, "r"], "place-brntn": [14.4, 19, "r"],
  "place-ogmnl": [9.2, 0, "r"], "place-mlmnl": [9.2, 1, "r"], "place-welln": [9.2, 2, "r"], "place-astao": [9.2, 3, "r"], "place-sull": [9.2, 4, "r"], "place-ccmnl": [9.2, 5, "r"], "place-north": [9.2, 6, "r"], "place-haecl": [9.2, 7, "r"], "place-state": [9.2, 8.6, "b"],
  "place-chncl": [7, 11, "l"], "place-tumnl": [6, 11.9, "l"], "place-bbsta": [5, 12.8, "l"], "place-masta": [4.2, 13.6, "l"], "place-rugg": [3.6, 14.4, "l"], "place-rcmnl": [3.6, 15.2, "l"], "place-jaksn": [3.6, 16, "l"], "place-sbmnl": [3.6, 16.8, "l"], "place-grnst": [3.6, 17.6, "l"], "place-forhl": [3.6, 18.4, "l"],
  "place-bomnl": [7, 6.4, "l"], "place-gover": [8, 7.4, "l"], "place-aqucl": [10.6, 8.6, "r"], "place-mvbcl": [11.8, 7.6, "r"], "place-aport": [12.8, 6.6, "r"], "place-wimnl": [13.6, 5.6, "r"], "place-orhte": [13.6, 4.6, "r"], "place-sdmnl": [13.6, 3.6, "r"], "place-bmmnl": [13.6, 2.6, "r"], "place-rbmnl": [13.6, 1.6, "r"], "place-wondl": [13.6, .6, "r"],
};
const mbta = (s: string) => chain(s.split(" ").map(x => "place-" + x).join(" "));
export const BOSTON_LINKS = [
  ...mbta("alfcl davis portr harsq cntsq knncl chmnl pktrm dwnxg sstat brdwy andrw jfk shmnl fldcr smmnl asmnl cedgr butlr miltt cenav valrd capst matt"), ...mbta("jfk nqncy wlsta qnctr qamnl brntn"),
  ...mbta("ogmnl mlmnl welln astao sull ccmnl north haecl state dwnxg chncl tumnl bbsta masta rugg rcmnl jaksn sbmnl grnst forhl"), ...mbta("bomnl gover state aqucl mvbcl aport wimnl orhte sdmnl bmmnl rbmnl wondl"),
];

export const U = 46, V = 38;
/** One network's drawing: where its stations are, its track, the part of the plane it covers, and the names that are shown on a phone too. */
export type Drawing = { spots: Record<string, Spot>; links: [string, string][]; view: { x: number; y: number; w: number; h: number }; main: Set<string>; middle: string };
const BAY: Drawing = { spots: SPOTS, links: LINKS, view: { x: -46, y: -42, w: 17.9 * U + 60, h: 20.8 * V + 66 }, main: new Set(["RICH", "ANTC", "DUBL", "BERY", "MLBR", "MCAR", "EMBR"]), middle: "LAKE" };
const HUB: Drawing = { spots: BOSTON, links: BOSTON_LINKS, view: { x: -112, y: -26, w: 906, h: 19.8 * V + 76 }, main: new Set(["alfcl", "ogmnl", "wondl", "forhl", "brntn", "asmnl", "matt", "dwnxg"].map(x => "place-" + x)), middle: "place-dwnxg" };
export const drawing = (net: Net) => net === MBTA ? HUB : BAY;
export const px = (d: Drawing, s: string) => [d.spots[s][0] * U, d.spots[s][1] * V] as const;
