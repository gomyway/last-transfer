# Last Transfer

**Live:** https://main.dxhd9ikc9lrcl.amplifyapp.com (on AWS Amplify Hosting) · **Code:** https://github.com/gomyway/last-transfer

Late at night, one late train can strand you. Which train should you be on, is home still possible, and how long should the connecting train wait?

**Going home late?** Under "Can I still get home?", choose where you get on, where you are going and the night. The page names the train to be on: the latest one that still gets you home if it runs up to 15 minutes late. From the airport to Downtown Berkeley that is the 12:00 a.m.; the 12:15, the last, gets you there only if it is at most 4 minutes late. One button puts the train in your calendar, with a reminder 30 minutes before.

Between two stations, the last train fails within 15 minutes of delay in 4,656 of 9,784 journeys (48%) on four January nights. In 4,372 of those (94%) another train after 11:30 p.m. does not, and it leaves a median of 11 minutes earlier ([count and assumptions](proof/cases/margins.txt)).

**Already on a late train?** Press "Use tonight's trains, live": it finds your last way home tonight and asks BART how late the trains at your station are. It starts at Coliseum, because BART's live board does not cover Oakland Airport. Or put in your own station, destination, train and delay. The page says whether you still get there, at which change it breaks and by how many minutes, and which delays you can survive. If the journey is lost, it finds the hold that brings it back, says what that hold costs others, and writes a request you can show to staff and a message for someone who can fetch you.

**At the control desk.** Pick a late train. Last Transfer shows every station pair that loses its last journey, then the result of holding the connecting train for 1, 2, 3, 4 or 5 minutes. The first example: the 12:15 a.m. train from Oakland Airport is 7 minutes late (a simulated delay), and 35 stations can no longer be reached from the airport. A 3-minute hold brings all 35 back, however long BART's last trains wait for each other at MacArthur: we tried every wait from 0 to 10 minutes.

Our entry for the AWS Amplify your Ideas competition, Social Good (`#social-good`). Built with AI agents and the AWS Amplify skill: see [proof/](proof/README.md).

## What BART already does

BART calls it the [Grand Meet](https://bsky.app/profile/bart.gov/post/3mb5f4rvrgk2m): the last four trains of the night meet at MacArthur for a timed transfer. [Wikipedia](https://en.wikipedia.org/wiki/MacArthur_station_(BART)) says that they wait if one of them is delayed. We found no figure for how long, so the visitor sets it, from 0 to 10 minutes. We start at 0, the printed timetable, because any other number would be a guess. The page then shows the result at every wait.

| Wait at MacArthur | Airport train 7 min late: hold 3 | hold 4 | hold 5 | Antioch train 3 min late (second example): no hold | hold 1 |
|---|---|---|---|---|---|
| 0 | 0 dark | 30 dark | 30 dark | 12 dark | 0 dark |
| 1 | 0 | 0 | 30 | 0 | 0 |
| 2 to 10 | 0 | 0 | 0 | 27 | 27 |

So "hold 3 minutes" stands at every wait. "4 minutes is too long" is true only at a wait of 0. The second example needs its 1-minute hold only at a wait of 0; from 2 minutes the wait itself makes the Berryessa train miss the last Dublin train at Bay Fair.

What Last Transfer adds: trains that meet anywhere else, such as the airport train at Coliseum, and what each minute of holding does to every station pair.

## Run it

Needs Node.js 22.6 or later and nothing else. In a clone of this repository, install, test and check that the app starts. This ends by itself:

```sh
npm ci
npm test
npm run build
npm start -- --host 127.0.0.1 --port 4399 --strictPort & sleep 8
node -e "fetch('http://127.0.0.1:4399/').then(r => { console.log('the app answers', r.status); process.exit(r.ok ? 0 : 1) })"
kill $!
```

To use the app on your computer, start it and open the address it prints. It runs until you press Ctrl+C:

```text
npm start
```

The benefit number below, worked out again from the timetable (one to a few minutes, no install needed):

```sh
npm run benefit
```

Rows marked P in this table also need Python 3, rows marked C need Chrome (set `CHROME` to its path if it is not `/usr/bin/google-chrome`).

| Command | What it does |
|---|---|
| `npm run build` | Builds the static site into `dist/` |
| `npm run benefit` | Runs 2,160 cases and prints the benefit number with its assumptions |
| `npm run margins` | Counts, over 9,784 journeys, how often the last train fails within 15 minutes of delay and how much earlier the train is that does not |
| `WAIT=5 npm run benefit` | The same with trains waiting up to 5 minutes at MacArthur |
| `npm run cases` | The same run, saved with inputs and outputs in `proof/cases/` |
| `npm run crosscheck` | P. Compares 40 saved cases with a second route finder, in Python 3 (`-- 380` for all) |
| `npm run case -- tests/last-transfer/macarthur.json` | Runs one case on the whole timetable |
| `npm run build && node scripts/screens.mjs OUT` | C. Photographs every state at 390 and 1280 pixels and checks contrast, tap size, overflow and console |
| `npm run build && node scripts/controls.mjs` | C. Uses the app by keyboard, presses every control, checks reduced motion |
| `npm run build && node scripts/rider.mjs OUT` | C. Tries the rider's side with 26 inputs, good and bad, the train to be on, its calendar file, every control and both widths |
| `npm run build && node scripts/tonight.mjs OUT` | C. Tries the live side with set clocks and [replies BART really sent](tests/last-transfer/boards/README.md), for the night cases with changed times and delays, and with failed requests (`REAL=1` also asks BART itself) |
| `SITE=http://localhost:4400/ node scripts/desk.mjs` | C. Tries 20 inputs, good and bad, on the control desk's side of a served site |
| `ALL=1 npm test` | Also compares the rider's route finder with the engine for 29,352 journeys (minutes, not seconds) |
| `npm run build && npm run phone` | C. Times the app at phone speed and checks it in Chrome |

## How it works

- Everything is calculated in the browser, in a web worker. There is no backend or account, and no request per hold. The one outside request is to BART's live board, after you press the button for it.
- `src/last-transfer/engine.ts` works out every reachable station pair on time, with the delay, and with the delay plus each hold. Before the app was built it passed a sealed test: 168 of 168 fields in 12 scenarios. The wait at MacArthur was added later, with a second sealed test: 1,920 of 1,920 fields in 96 cases. Its [answers](tests/last-transfer/wait-test/answers.json) came from the [second route finder](tests/last-transfer/meet_route.py) and were committed before the engine had the rule. At a wait of 0 the engine gives its old answers.
- `src/last-transfer/rider.ts` is the rider's side. The engine decides whether a journey is lost and which hold brings it back; a small route finder names the trains. A test fails if the two ever disagree. Its code is fetched after the first answer, and its worker starts only when that part of the page comes near the screen.
- `src/last-transfer/live.ts` picks tonight's timetable and reads BART's live board. A train on the board counts as a train in the timetable only if both end at the same station and the due times are within 3 minutes. Its delay is rounded up to whole minutes. If the board is more than 5 minutes old, or does not answer, the page says so and you set the delay.
- Each request to the worker has a number. A reply to anything but the newest request is dropped.
- `public/data/bart-v72.json` is the whole timetable. The app loads a 99 KB cut with the evening's trips; "Run it again on the whole timetable" repeats the case on the full file.

## Close entries in this competition

On 26 December 2026 at 12:27 UTC we counted the public entries again: 249 in all, 53 of them marked Social Good. We read what the closest ones say about themselves; we did not measure them. The first three are close in subject. Kavach and Wahi Vaada are close in purpose: they also help one person at a bad moment. Each name links to the entry's own app, because the five posts did not open without a login on that day.

| Entry | What it answers | What it shares with Last Transfer | What differs |
|---|---|---|---|
| [Car-Free Check](https://preview-dcan--car-free-check.amplify.app) | Can I make this trip by bus or train in Mercer County, New Jersey, at this hour? | One person, one trip, a published timetable | It covers any address and compares with driving. It says nothing of a late train or of holding one. |
| [Access Rehearsal](https://main.d1jgwojy508694.amplifyapp.com/) | Which step of a guest's route through a venue fails, for example when a lift is out? | Finds where a journey breaks | A venue, not a railway |
| [Doorway Rehearsal](https://doorway-rehearsal.amplify.app/) | Does the whole evening still work when a cinema's lift is out? | One repair may not save the whole journey | One fictional cinema |
| [Kavach](https://kavach.amplify.app) | Is this phone call a scam? | Help while it is happening, and a message to family | It listens to a live call; ours reads a train's delay |
| [Wahi Vaada](https://wahi-vaada.amplify.app) | Does this job contract match what the agent promised? | Your own case in, words to send out | Contracts. It works in Hindi and English; ours is in English only |

A word search of all 249 texts found one other entry about public transport, Car-Free Check. In these five texts we found nothing that makes one train late, holds another, and shows every station pair that the choice saves or breaks. That is what we claim as new here, among these entries and on that date, and nothing wider.

## Hosting

The site is plain files. It runs on AWS Amplify Hosting at https://main.dxhd9ikc9lrcl.amplifyapp.com, uploaded as a zip of the contents of `dist/`. It is on the AWS free plan, and $0 had been charged as of 26 December 2026, the day we last read the billing page.

| File | Purpose |
|---|---|
| `amplify.yml` | Build settings, used only if a build runs from Git |
| `customHttp.yml` | Response headers. The build copies it to the top level of `dist/` |
| `redirects.json` | The rule that shows `404.html` for an unknown address. It is not read from a zip: set it on the app |
| `amplify.jsonc` | Settings for the other route, Amplify Gen 3. Amplify Hosting does not use it |

To make the zip and try it on your own computer you need Python 3, `unzip` and Chrome. `serve.mjs` runs until you press Ctrl+C, so run `live.mjs` in a second terminal:

```text
npm ci && npm run build
python3 scripts/pack.py dist site.zip              # stops if a key, private path or source map is inside
mkdir site && unzip -q site.zip -d site
node scripts/serve.mjs site 4400                   # the same headers and error page, on this computer
node scripts/live.mjs http://localhost:4400 out site   # also takes the live address
```

The checks of the zip, the [deploy log](proof/hosting/deploy.txt) and the [checks on the live address](proof/hosting/live-address.txt) are in [proof/hosting/](proof/hosting/README.md).

## What was measured

| | Result |
|---|---|
| Cases run | 2,160: every train still running at 12:05 a.m. on four real service days, 1 to 15 minutes late |
| Cases that lose station pairs | 380. One hold restores every pair in 132, some pairs in 60, none in 188: [the full list](proof/cases/failing.md) |
| Second route finder, supplied with the engine | 4,180 of 4,180 pair lists agree, across all 380 cases |
| Holding by rule of thumb | 1,112 of 1,364 holds (82%) bring back no pair with no wait at MacArthur; 80% to 86% at waits of 1, 2, 5 and 10 minutes: [assumptions](proof/cases/benefit.txt) |
| First answer at phone speed | 1.6 s, median of 5 runs on a shared computer; earlier builds took 1.4 to 1.7 s, depending on its load: [setting and limits](proof/hosting/phone.json) |

## Limits

- Dana, the night controller on the page, is invented. So is the habit behind the benefit number: see its assumptions.
- The control desk uses the published timetable, not live trains. Its delays are simulated. The rider's side takes one train's delay from BART's live board and assumes every other train is on time.
- BART's live board does not cover Oakland Airport: at every look on 26 December 2026 (4:21 to 8:33 a.m.) its reply for the airport was empty, and its full list had 49 stations, without the airport. So the live button starts at Coliseum. If you choose the airport, the page says this and you set the delay yourself, as in the first example.
- The live board helps from about 11:30 p.m., when the trains this page covers appear on it. On the morning of 26 December 2026 we compared [the real board](proof/hosting/live-board.txt) with the timetable: 761 of 763 rows matched, among them all 46 late ones, none more than 4 minutes late. We have not used it on a platform during a real delay.
- The wait at MacArthur follows our own rule: a last train waits for the other line's last trains if their riders can board within the set time, and otherwise leaves. No train waits at other stations. BART has [timed last trains at Bay Fair](https://bsky.app/profile/bart.gov/post/3mb5f7flsp22m) on New Year's Eve; we found nothing on a wait there.
- The 2,160 cases and the second route finder's 4,180 lists were worked out with no wait.
- It counts station pairs, never riders. We found no public count of riders on the last trains.
- The rider's side covers journeys that start after 11:30 p.m., and assumes only the first train is late. Asking for a hold does not mean getting one.
- The train to be on is chosen for one late train with every other train on time, for delays up to 15 minutes, by the published timetable. It is not a promise. An evening train before 11:30 p.m. may be safer still.
- The control desk covers 11 January to 8 August 2027; the rider's side starts on 26 December 2026.
- It tries one held train at a time, for up to 5 minutes. Trains do not make up time.
- Only journeys that start after a cutoff count: 12:05 a.m. in the first example, midnight in the second, 12:10 a.m. in the third. It can be changed under "What is counted".

## Data and licence

The code is under the [MIT licence](LICENSE). The timetable is not: see [its source, receipt and terms](public/data/SOURCE.md). To rebuild it you need Python 3 and the archive named there, `google_transit.zip`, which is not in this repository. The import stops if the archive's SHA-256 differs:

```text
python3 scripts/import_feed.py google_transit.zip public/data/bart-v72.json
python3 scripts/make_evening.py public/data/bart-v72.json public/data/bart-v72-evening.json
```

Last Transfer is independent and not endorsed by the transit agency.
