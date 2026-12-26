// Our own schematic drawing. Positions are ours, in grid units; track links are checked against the timetable in a test.
type Spot = [x: number, y: number, label: "r" | "l" | "t" | "b"];
export const SPOTS: Record<string, Spot> = {
  RICH: [5, 0, "l"], DELN: [5, 1, "l"], PLZA: [5, 2, "l"], NBRK: [5, 3, "l"], DBRK: [5, 4, "l"], ASHB: [5, 5, "l"], MCAR: [5, 6, "l"],
  ROCK: [6, 5, "r"], ORIN: [7, 4, "r"], LAFY: [8, 3, "r"], WCRK: [9, 2, "r"], PHIL: [10, 1, "r"], CONC: [11, 0, "t"],
  NCON: [12.4, 0, "b"], PITT: [13.8, 0, "t"], PCTR: [15.2, 0, "b"], ANTC: [16.6, 0, "t"],
  "19TH": [5, 7, "r"], "12TH": [5, 8, "r"], LAKE: [6, 9, "r"], FTVL: [7, 10, "r"], COLS: [8, 11, "r"], OAKL: [6.7, 12.3, "b"],
  SANL: [9, 12, "r"], BAYF: [10, 13, "l"], CAST: [11.8, 13, "t"], WDUB: [13.8, 13, "t"], DUBL: [15.8, 13, "t"],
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
