// The buses of each network. Kept apart from nets.ts, so the first answers do not wait for it.
type Buses = { file: string; agency: string; /** The last day of its timetable. */ ends: string; live: [string, string]; /** What is not in it. */ without: string };
export const BUSES: Record<string, Buses> = {
  bart: { file: "/data/bus-bart.json", agency: "AC Transit", ends: "2027-04-03", live: ["Check the bus with AC Transit", "https://www.actransit.org/realtime"], without: "Only AC Transit's buses are here: no Muni, SamTrans or other company." },
  boston: { file: "/data/bus-boston.json", agency: "the MBTA", ends: "2027-03-31", live: ["Check the bus with the MBTA", "https://www.mbta.com/schedules/bus"], without: "Only the MBTA's buses are here." },
};
