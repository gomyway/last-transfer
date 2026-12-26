import type { Case } from "./timetable.ts";

const RICHMOND = "2061280", SATURDAY = "2027-01-23";
export const EXAMPLES: { id: string; label: string; note: string; case: Case }[] = [
  { id: "LT-02", label: "One minute too many", note: "Airport train, 7 min late", case: {
    date: SATURDAY, earliest: "24:05", late: { trip: "2049692", seq: 0, minutes: 7 },
    connection: { from: { trip: "2049692", seq: 1 }, to: { trip: RICHMOND, seq: 10 } } } },
  { id: "LT-10", label: "Less than you think", note: "Antioch train, 3 min late", case: {
    date: SATURDAY, earliest: "24:05", late: { trip: "2061208", seq: 0, minutes: 3 },
    connection: { from: { trip: "2061208", seq: 15 }, to: { trip: RICHMOND, seq: 14 } } } },
  { id: "LT-07", label: "Too late to save", note: "Berryessa train, 11 min late", case: {
    date: SATURDAY, earliest: "24:10", late: { trip: "2061338", seq: 0, minutes: 11 },
    connection: { from: { trip: "2061338", seq: 13 }, to: { trip: "2061703", seq: 0 } } } },
];
