# Real cases, inputs and outputs

- `cases.jsonl`: one line per case, with its input, lost pairs, and the pairs each hold restores or newly loses. For a case that loses pairs, the best connecting train is the one kept.
- `failing.md`: cases that no hold fully solves, and errors (none).
- `benefit.txt`: the benefit number and its assumptions. `summary.json` has the counts.
- `crosscheck.txt`: agreement with the second route finder in `tests/last-transfer/check_route.py`.
- `arrive.txt`: "there by a time", 150 journeys for each network, with inputs, the answer from the published timetable and whether the app agrees (`ARRIVE=file npm test`). A line that starts with DIFFERS would show both answers; there is none. `arrive-benefit.txt`: its benefit number and assumptions (`npm run arrive`).
- `phone.json`: phone-speed timing and browser checks.

Made on 2026-12-26 by `npm run cases`, `npm run crosscheck -- 380` and `npm run phone`.
