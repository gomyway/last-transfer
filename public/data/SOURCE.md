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

## Boston: MBTA

MassDOT (the Massachusetts Department of Transportation) is the provider of this data.

| | |
|---|---|
| Archive | https://cdn.mbta.com/MBTA_GTFS.zip (GTFS, "Winter 2027, 2026-12-24T17:22:21+00:00, version D") |
| SHA-256 of the archive | `9f5e3a6b599dfb446a2491711e000ac7cba736e47a892de255cdd7afcc126e01` |
| `mbta-to-2027-03-31-evening.json` | the trips of the Red, Orange, Blue and Mattapan lines still running at 11:30 p.m. or later, 26 December 2026 to 31 March 2027, cut by `scripts/import_net.py`; SHA-256 `787ced623babcae788137a63cbac71ddb7662b40c08cab7d6546e28d6d407db5` |
| Live delays | https://api-v3.mbta.com/predictions, asked without a key, for one station or for the four lines, only when a visitor presses a live button. It allows 20 requests a minute; the page sends at most 12. Nothing from it is stored |

The files named `day-` hold every trip of one kind of day, for both networks: `day-bart-20270111.json` serves 11 January 2027 and every later day on which the same services run. They are cut by `scripts/import_day.py` from the same three archives. Which date uses which file is in `src/last-transfer/days.ts`.

No time was edited. The field `follow` (120 seconds) in the file is our own rule, not MassDOT's: how close a train may follow the one ahead of it.

### Licence

[MassDOT Developers License Agreement](https://cdn.mbta.com/sites/default/files/2023-08/mbta-massdot-develop-license-agreement.pdf), read 2026-12-27. It "hereby grants You (Licensee) non-exclusive, limited, and revocable rights to use, reproduce, and redistribute the Data", which includes "real-time and static transportation data". It asks us to "Clearly acknowledge MassDOT as the provider of the Data", and not to use its "logos or trademarks in connection with the Data". This project uses no logo or map of theirs.

## Both

The MIT licence of this repository covers the code, not these data files. Last Transfer is independent and not endorsed by the District, the MBTA or MassDOT.
