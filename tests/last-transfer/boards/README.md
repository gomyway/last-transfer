# Real replies from BART's live board

Saved as sent by `api.bart.gov` (`cmd=etd`, `json=y`) on 26 December 2026, 8:33 a.m. Pacific time. Nothing in them is changed.

| File | Asked for | What it is |
|---|---|---|
| `COLS.json` | Coliseum | Trains to five last stations, two of them late |
| `DUBL.json` | Dublin/Pleasanton | Two trains |
| `OAKL.json` | Oakland Airport | How BART answers when it has no trains to list. The airport was empty at every look that day |
| `refused.json` | `ZZZZ`, not a station | BART's refusal, sent with status 400 |

The board of all stations (`orig=ALL`) at the same minute had 49 stations, each with trains; Oakland Airport was the one missing.

No reply from after 11:30 p.m. is saved yet. The night cases in `scripts/tonight.mjs` therefore take `COLS.json` and change only its clock, and the minutes, delay and cancel mark of one train.

## The MBTA's live feed

`dwnxg.json` is the reply of `api-v3.mbta.com/predictions` for Downtown Crossing on 26 December 2026, sent with `Last-Modified: Sun, 27 Dec 2026 02:55:46 GMT` (9:55 p.m. in Boston), unchanged. The night cases in `scripts/tonight.mjs` build replies of the same shape from the timetable, with delays we set.
