# Where the timetables and live delays come from

## San Francisco Bay Area: BART

| | |
|---|---|
| Publisher | San Francisco Bay Area Rapid Transit District |
| Archive | https://www.bart.gov/dev/schedules/google_transit.zip (GTFS, feed version 72) |
| SHA-256 of the archive | `6f254a5d3d4c728f0b96241cbc5cf87017cca1d9b290c17fda97d179c04a213f` |
| `bart-v72.json` | the whole timetable, compiled by `scripts/import_feed.py`; SHA-256 `86d05c8b4cb0193fe13222e6d43eaac30c595b4e4a6acf3f55ae0cf5ea9c89ad` |
| `bart-v72-evening.json` | the trips still running at 11:10 p.m. or later, cut by `scripts/make_evening.py`; SHA-256 `9943c5347ff998b650156a4f95144c220e6671e38011a582e8692d53baee2e2e` |
| `bart-to-2027-01-10-evening.json` | the evening trips from 26 December 2026 to 10 January 2027, for the rider's side; made by `scripts/import_now.py` from [BART's current archive](https://www.bart.gov/sites/default/files/2026-12/google_transit_20260810-20270108_v06.zip), SHA-256 `0147b809d264acbb6b882ffd4d73f886abf2c5c77779c04448899f4416a87202`; SHA-256 of the file `032fcabda1c644ebb0b581d1ca087dbd8688da1bc40f61db6af90a0823c2bdb1` |

The two live buttons also ask BART's public departures API, https://api.bart.gov/api/etd.aspx, for one station or for all, with the public key BART prints on [its API page](https://www.bart.gov/schedules/developers/api). Nothing from it is stored.

No time in these files was edited. Fares and shapes were left out.

### Licence

The data is used under the [Developer License Agreement](https://www.bart.gov/schedules/developers/developer-license-agreement), read 2026-12-26. It grants "non-exclusive, limited and revocable rights to use, reproduce, and redistribute" the data. The data comes "as is" and "as available", without warranty, and the District keeps title to it. Its trademarks and copyrighted materials may not be used with the data; this project uses no logo or map of theirs.

## Night buses: AC Transit

| | |
|---|---|
| Publisher | Alameda-Contra Costa Transit District (AC Transit), [data page](https://www.actransit.org/data-api-resource-center) |
| Archive | GTFS, feed version S1000256, 9 August 2026 to 3 April 2027, fetched 2026-12-27 |
| SHA-256 of the archive | `073404069aa19e66ee7f1a723b161aad9d60eb85ff5c75621e0e4f54fba05e22` |
| `bus-bart.json` | the buses still running at 11:30 p.m. or later, and those that start before 5 a.m., for the nights of 26 December 2026 to 2 April 2027, cut by `scripts/import_bus.py`; SHA-256 `31e677ffc8e8f61c2236ba0f903db6995acf2d0603ac89bc86381319fd3fb2a5` |

Used only when no train gets the rider home. Not covered: every other bus company (Muni, SamTrans, VTA, County Connection and more), the nights from 3 April 2027 on, and the night of 13 March 2027, when the clocks change. No time was edited. Walking times are our own estimate, from the straight line between two places.

### Terms

[Data Terms and Conditions](https://www.actransit.org/data-terms-and-conditions/), read 2026-12-27. They grant "non-exclusive, limited and revocable rights to use, reproduce, and redistribute AC Transit Data". AC Transit keeps title to it, and its trademarks may not be used with it; this project uses no logo of theirs. Its disclaimer:

> Data is provided on an “as is” and “as available” basis. AC Transit makes no representations or warranties of any kind, express or implied. AC Transit disclaims all warranties, express or implied, including but not limited to implied warranties of merchantability and fitness for a particular purpose. AC Transit and its employees, officers, directors and agents will not be liable for damages of any kind arising from the use of Data including but not limited to direct, indirect, incidental, punitive and consequential damages. AC Transit does not warrant that Data will be error-free and assumes no responsibility for anyone’s use of the information.

## Boston: MBTA

MassDOT (the Massachusetts Department of Transportation) is the provider of this data.

| | |
|---|---|
| Archive | https://cdn.mbta.com/MBTA_GTFS.zip (GTFS, "Winter 2027, 2026-12-24T17:22:21+00:00, version D") |
| SHA-256 of the archive | `9f5e3a6b599dfb446a2491711e000ac7cba736e47a892de255cdd7afcc126e01` |
| `mbta-to-2027-03-31-evening.json` | the trips of the Red, Orange, Blue and Mattapan lines still running at 11:30 p.m. or later, 26 December 2026 to 31 March 2027, cut by `scripts/import_net.py`; SHA-256 `787ced623babcae788137a63cbac71ddb7662b40c08cab7d6546e28d6d407db5` |
| `bus-boston.json` | the MBTA's night buses to 31 March 2027, cut from the same archive in the same way; not covered: the night of 13 March 2027; SHA-256 `36efb39ac6a1f1768464af8f0966e55043bb40ee821c46949b37797790e6a8ce` |
| Live delays | https://api-v3.mbta.com/predictions, asked without a key, for one station or for the four lines, only when a visitor presses a live button. It allows 20 requests a minute; the page sends at most 12. Nothing from it is stored |

The files named `day-` hold every trip of one kind of day, for both networks: `day-bart-20270111.json` serves 11 January 2027 and every later day on which the same services run. They are cut by `scripts/import_day.py` from the same three archives. Which date uses which file is in `src/last-transfer/days.ts`.

No time was edited. The field `follow` (120 seconds) in the file is our own rule, not MassDOT's: how close a train may follow the one ahead of it.

### Licence

[MassDOT Developers License Agreement](https://cdn.mbta.com/sites/default/files/2023-08/mbta-massdot-develop-license-agreement.pdf), read 2026-12-27. It "hereby grants You (Licensee) non-exclusive, limited, and revocable rights to use, reproduce, and redistribute the Data", which includes "real-time and static transportation data". It asks us to "Clearly acknowledge MassDOT as the provider of the Data", and not to use its "logos or trademarks in connection with the Data". This project uses no logo or map of theirs.

## Both

The MIT licence of this repository covers the code, not these data files. Last Transfer is independent and not endorsed by the District, AC Transit, the MBTA or MassDOT.
