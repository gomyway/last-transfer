import type { Case } from "./timetable.ts";

// The second holds only while trains do not wait at MacArthur: at a wait of 1 minute nothing is lost, from 2 minutes the wait itself loses 27 pairs.
// Inputs of three sealed scenarios. tests/last-transfer/app.test.ts checks each against its sealed answer.
export const EXAMPLES: { id: string; label: string; note: string; case: Case }[] = [
  { id: "LT-02", label: "Three minutes are enough", note: "Airport train, 7 min late (simulated)", case: {
    date: "2027-01-23", earliest: "24:05", late: { trip: "2049692", seq: 0, minutes: 7 },
    connection: { from: { trip: "2049692", seq: 1 }, to: { trip: "2061280", seq: 10 } } } },
  { id: "LT-10", label: "It depends on the wait", note: "Antioch train, 3 min late (simulated)", case: {
    date: "2027-05-24", earliest: "24:00", late: { trip: "2062489", seq: 4, minutes: 3 },
    connection: { from: { trip: "2062489", seq: 15 }, to: { trip: "2062559", seq: 14 } } } },
  { id: "LT-07", label: "The wrong train", note: "Berryessa train, 8 min late (simulated)", case: {
    date: "2027-06-25", earliest: "24:10", late: { trip: "2105845", seq: 2, minutes: 8 },
    connection: { from: { trip: "2105845", seq: 13 }, to: { trip: "2106240", seq: 0 } } } },
];
