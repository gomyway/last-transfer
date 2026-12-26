# Where the timetable comes from

| | |
|---|---|
| Publisher | San Francisco Bay Area Rapid Transit District |
| Archive | https://www.bart.gov/dev/schedules/google_transit.zip (GTFS, feed version 72) |
| SHA-256 of the archive | `6f254a5d3d4c728f0b96241cbc5cf87017cca1d9b290c17fda97d179c04a213f` |
| `bart-v72.json` | the whole timetable, compiled by `scripts/import_feed.py`; SHA-256 `86d05c8b4cb0193fe13222e6d43eaac30c595b4e4a6acf3f55ae0cf5ea9c89ad` |
| `bart-v72-evening.json` | the trips still running at 11:10 p.m. or later, cut by `scripts/make_evening.py`; SHA-256 `9943c5347ff998b650156a4f95144c220e6671e38011a582e8692d53baee2e2e` |
| `bart-to-2027-01-10-evening.json` | the evening trips from 26 December 2026 to 10 January 2027, for the rider's side; made by `scripts/import_now.py` from [BART's current archive](https://www.bart.gov/sites/default/files/2026-12/google_transit_20260810-20270108_v06.zip), SHA-256 `0147b809d264acbb6b882ffd4d73f886abf2c5c77779c04448899f4416a87202`; SHA-256 of the file `032fcabda1c644ebb0b581d1ca087dbd8688da1bc40f61db6af90a0823c2bdb1` |

"Use tonight's trains, live" also asks BART's public departures API, https://api.bart.gov/api/etd.aspx, for one station at a time, with the public key BART prints on [its API page](https://www.bart.gov/schedules/developers/api). Nothing from it is stored.

No time in these files was edited. Fares and shapes were left out.

## Licence

The data is used under the [Developer License Agreement](https://www.bart.gov/schedules/developers/developer-license-agreement), read 2026-12-26. It grants "non-exclusive, limited and revocable rights to use, reproduce, and redistribute" the data. The data comes "as is" and "as available", without warranty, and the District keeps title to it. Its trademarks and copyrighted materials may not be used with the data; this project uses no logo or map of theirs.

The MIT licence of this repository covers the code, not these data files. Last Transfer is independent and not endorsed by the District.
