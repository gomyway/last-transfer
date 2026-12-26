# Where the timetable comes from

| | |
|---|---|
| Publisher | San Francisco Bay Area Rapid Transit District |
| Archive | https://www.bart.gov/dev/schedules/google_transit.zip (GTFS, feed version 72) |
| SHA-256 of the archive | `6f254a5d3d4c728f0b96241cbc5cf87017cca1d9b290c17fda97d179c04a213f` |
| `bart-v72.json` | the whole timetable, compiled by `scripts/import_feed.py`; SHA-256 `86d05c8b4cb0193fe13222e6d43eaac30c595b4e4a6acf3f55ae0cf5ea9c89ad` |
| `bart-v72-evening.json` | the trips still running at 11:10 p.m. or later, cut by `scripts/make_evening.py`; SHA-256 `9943c5347ff998b650156a4f95144c220e6671e38011a582e8692d53baee2e2e` |

No time in these files was edited. Fares and shapes were left out.

## Licence

The data is used under the [Developer License Agreement](https://www.bart.gov/schedules/developers/developer-license-agreement), read 2026-12-26. It grants "non-exclusive, limited and revocable rights to use, reproduce, and redistribute" the data. The data comes "as is" and "as available", without warranty, and the District keeps title to it. Its trademarks and copyrighted materials may not be used with the data; this project uses no logo or map of theirs.

The MIT licence of this repository covers the code, not these data files. Last Transfer is independent and not endorsed by the District.
