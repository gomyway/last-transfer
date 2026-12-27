# Last Transfer

**Live:** https://main.dxhd9ikc9lrcl.amplifyapp.com (on AWS Amplify Hosting) · **Code:** https://github.com/gomyway/last-transfer

One late train can make you miss a flight, and late at night it can strand you. Which train should you be on, is home still possible, and how long should the connecting train wait?

It works for two networks, each with its own timetable, time zone and live delays: **BART** around San Francisco (26 December 2026 to 8 August 2027) and **the MBTA subway in Boston**, on the Red, Orange, Blue and Mattapan lines (26 December 2026 to 31 March 2027; the Green Line is left out). Choose the city at the top of the page.

**Going home late?** The page starts with "Can I still get home?". Choose where you get on, where you are going and the night. The page names the train to be on: the latest one that still gets you home if it runs up to 15 minutes late. From the airport to Downtown Berkeley that is the 12:00 a.m.; the 12:15, the last, gets you there only if it is at most 4 minutes late. One button puts the train in your calendar, with a reminder 30 minutes before.

Between two BART stations, the last train fails within 15 minutes of delay in 4,656 of 9,784 journeys (48%) on four January nights. In 4,368 of those (94%) another train after 11:30 p.m. does not, and it leaves a median of 12 minutes earlier. In Boston it fails in 8,312 of 13,688 journeys (61%), and in 8,306 of those another train does not, a median of 15 minutes earlier ([count and assumptions](proof/cases/margins.txt)).

**Have to be somewhere by a time?** Press "There by a time, any hour" and set the day and the time. This works at every hour the trains run. The page names the latest train that still gets you there in time if it runs 15 minutes late, and beside it the latest for 10 and for 5 minutes, with the same row of lamps. It says so when no train is that safe. From Downtown Berkeley to Oakland Airport by 9:00 a.m. on Monday 25 January 2027 that is the 8:04 a.m.; the 8:17 is the latest by the timetable, but is in time only if it is at most 3 minutes late.

**The benefit of this, as a number:** between two BART stations by day, the latest train that is in time by the timetable gets you there too late in **46 of 100 journeys** if it runs just 5 minutes late (2,231 of 4,873). The assumptions: every pair of stations counts once on a Monday and once on a Saturday, not weighted by riders; the time to be there is a whole hour from 7 a.m. to 8 p.m.; the delay is simulated, on the first train only; every other train is on time. In Boston it is 72 of 100. `npm run arrive` prints it again ([output](proof/cases/arrive-benefit.txt)).

**Already on a late train?** Open "Is your train already late?" and press "Use tonight's trains, live": it finds your last way home tonight and asks BART or the MBTA how late the trains at your station are. At BART it starts at Coliseum, because BART's live board does not cover Oakland Airport. Or put in your own station, destination, train and delay. The page says whether you still get there, at which change it breaks and by how many minutes, and which delays you can survive. If the journey is lost, it finds the hold that brings it back, says what that hold costs others, and writes a request you can show to staff and a message for someone who can fetch you.

**No train left?** Then the page looks for a night bus and gives every stop, walk and time. The first example: miss the last Richmond train at Coliseum, and AC Transit's 805 at 12:47 a.m. and 800 at 1:41 a.m. get you to Downtown Berkeley at about 2:00 a.m. Nobody has to agree to it. In Boston it uses the MBTA's buses.

**The benefit of this, as a number:** of the BART journeys above whose last train fails within 15 minutes of delay, a night bus still gets you home by 5 a.m. in **48 of 100** (2,224 of 4,656), a median of 55 minutes later than the train would have. In Boston it is 55 of 100 (4,607 of 8,312, of which 1,081 on foot), 36 minutes later. The rest have no bus in these timetables, and the page says so. The assumptions: the same pairs and nights, the shortest simulated delay that breaks the journey, buses on time, walking times estimated ([output](proof/cases/bus-benefit.txt)).

**At the control desk.** Press "Use tonight's delays, live" and the desk takes the real delays of the late-night trains that are running now, or says plainly why it cannot: no answer, too old, refused, or no such train yet. Until then the delay is simulated, and the page says so. Or pick a late train yourself. Last Transfer shows every station pair that loses its last journey, then the result of holding the connecting train for 1, 2, 3, 4 or 5 minutes. The first example: the 12:15 a.m. train from Oakland Airport is 7 minutes late (a simulated delay), and 35 stations can no longer be reached from the airport. A 3-minute hold brings all 35 back, however long BART's last trains wait for each other at MacArthur: we tried every wait from 0 to 10 minutes. In Boston the first example is the 12:12 a.m. from Mattapan to Ashmont, 7 minutes late: 84 station pairs lose their last journey, and holding the last Alewife train 3 minutes brings all 84 back.

Our entry for the AWS Amplify your Ideas Competition, Social Good (`#social-good`). Built with AI agents and the AWS Amplify skill: see [proof/](proof/README.md).

## What BART already does

BART calls it the [Grand Meet](https://bsky.app/profile/bart.gov/post/3mb5f4rvrgk2m): the last four trains of the night meet at MacArthur for a timed transfer. [Wikipedia](https://en.wikipedia.org/wiki/MacArthur_station_(BART)) says that they wait if one of them is delayed. We found no figure for how long. The answers use 0, the printed timetable, because any other number would be a guess. A table at the foot of the page shows the result at every wait from 0 to 10 minutes.

Whether the MBTA holds its last trains for each other we do not know: one search found nothing. The page says so, and assumes that they do not wait. The reasons are folded with "The change at…" at the desk.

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

To use the app on your computer, start it and open http://localhost:4300. It stops by itself after 10 minutes:

```text
npm start -- --port 4300 --strictPort & sleep 600; kill $!
```

The benefit number under "What was measured", worked out again from the timetable (one to a few minutes, no install needed):

```sh
npm run benefit
```

Rows marked P in this table also need Python 3, rows marked C need Chrome (set `CHROME` to its path if it is not `/usr/bin/google-chrome`).

| Command | What it does |
|---|---|
| `npm run build` | Builds the static site into `dist/` |
| `npm run benefit` | Runs 2,160 cases and prints the benefit number with its assumptions |
| `npm run margins`, `npm run margins -- boston` | Counts, over 9,784 journeys at BART and 13,688 in Boston, how often the last train fails within 15 minutes of delay and how much earlier the train is that does not |
| `npm run arrive`, `npm run arrive -- boston` | Counts how often the latest train that is in time by the timetable is too late when it runs 5 minutes late (2 minutes for BART, 10 for Boston) |
| `node --experimental-strip-types scripts/bus_benefit.ts`, and the same with `boston` | Counts how many of the journeys whose last train fails a night bus still brings home by 5 a.m. (a minute or two each) |
| `WAIT=5 npm run benefit` | The same with trains waiting up to 5 minutes at MacArthur |
| `npm run cases` | The same run, saved with inputs and outputs in `proof/cases/` |
| `npm run crosscheck` | P. Compares 40 saved cases with a second route finder, in Python 3 (`-- 380` for all) |
| `npm run case -- tests/last-transfer/macarthur.json` | Runs one case on the whole timetable |
| `npm run build && node scripts/screens.mjs OUT` | C. Photographs every state at 390 and 1280 pixels and checks contrast, tap size, overflow and console |
| `npm run build && node scripts/controls.mjs` | C. Uses the app by keyboard, presses every control, checks reduced motion |
| `npm run build && node scripts/rider.mjs OUT` | C. Tries the rider's side with 31 inputs, good and bad, on both networks, the train to be on, its calendar file, every control and both widths |
| `npm run build && node --experimental-strip-types scripts/tonight.mjs OUT` | C. Tries live delays, for the rider and at the desk, on both networks, with set clocks and [replies the feeds really sent or in their shape](tests/last-transfer/boards/README.md), and with late, refused and failed answers (`REAL=1` also asks the feeds themselves) |
| `npm run build && (node scripts/serve.mjs dist 4400 & sleep 2; SITE=http://localhost:4400/ node scripts/desk.mjs; kill $!)` | C. Tries 24 inputs, good and bad, on the control desk's side of a served site |
| `npm run build && (node scripts/serve.mjs dist 4400 & sleep 2; node scripts/arrive.mjs; kill $!)` | C. Tries "there by a time" on both networks at both widths, against answers from the published timetables, and counts the visible elements of the page |
| `npm run build && node scripts/bus.mjs OUT` | C. Tries the night bus on both networks at both widths, with the last train gone and with bus files that do not load |
| `ALL=1 npm test` | Also compares the rider's route finder with the engine for 29,352 journeys (minutes, not seconds) |
| `npm run build && npm run phone` | C. Times the app at phone speed and checks it in Chrome |

## How it works

- Everything is calculated in the browser, in a web worker. There is no backend or account, and no request per hold. The only outside requests are to the live feed of the chosen network, after you press the button for it.
- One timetable format and one engine serve both networks. `scripts/import_net.py` cuts any GTFS archive to it; from BART's archive it gives the same trips as BART's own import. What differs is in `src/last-transfer/nets.ts`: city, time zone, service day, files, first examples and links.
- Boston only: trains run minutes apart there on one track, so a train stays at least 2 minutes (or the planned gap, if shorter) behind the train ahead of it. Without this rule the page would promise a journey on a train stuck behind the late one. The 2 minutes are our choice. BART's answers do not use the rule, so there a train may pass a late one.
- `src/last-transfer/engine.ts` works out every reachable station pair on time, with the delay, and with the delay plus each hold. Before the app was built it passed a sealed test: 168 of 168 fields in 12 scenarios. The wait at MacArthur was added later, with a second sealed test: 1,920 of 1,920 fields in 96 cases. Its [answers](tests/last-transfer/wait-test/answers.json) came from the [second route finder](tests/last-transfer/meet_route.py) and were committed before the engine had the rule. At a wait of 0 the engine gives its old answers.
- `src/last-transfer/rider.ts` is the rider's side. The engine decides whether a journey is lost and which hold brings it back; a small route finder names the trains. A test fails if the two ever disagree. Its code is fetched after the first answer, and its worker starts only when that part of the page comes near the screen.
- `src/last-transfer/arrive.ts` answers "there by a time". It has no engine of its own: the late train, and in Boston the trains stuck behind it, move by the engine's rules, and the route finder is the rider's. It takes one train after another, back from the time you set, and tries each on time and 1 to 15 minutes late. The delay starts where you get on; a journey never rides back through its first station; arriving on the minute is in time.
- The whole day is loaded only for that question. All of Boston's timetable would be 4.9 MB (848 KB with gzip), too slow for a phone. So `scripts/import_day.py` writes one file for each kind of day, in the same format: 60 to 82 KB with gzip for BART, 99 to 131 KB for Boston. Every trip of the day is in it, so no hour is left out. A time before 4 a.m. belongs to the night after the day you choose.
- `src/last-transfer/live.ts` reads the live feeds: BART's board, and the MBTA's predictions, which carry the timetable's own trip numbers and planned times. A train on BART's board counts as a train in the timetable only if both end at the same station and the due times are within 3 minutes. Its delay is rounded up to whole minutes, and the page says so. At the ends of its lines the MBTA names a track that the timetable file does not have; the page then takes the station of that name. If the board is more than 5 minutes old, refuses or does not answer, the page says so and the delay stays simulated or yours to set. The page sends at most 12 requests in a minute (the MBTA allows 20) and asks the same question at most once in 10 seconds. A delay is called live only if the feed gave it in this visit; one that comes with a link is called that.
- Each request to the worker has a number. A reply to anything but the newest request is dropped.
- `public/data/bart-v72.json` is BART's whole timetable, for the tests. The app loads the evening's trips: 99 KB for BART, 475 KB for Boston (53 KB with gzip).
- The rules: a journey counts if it starts after the cutoff by the timetable (12:05 a.m. in both first examples; from now on when the desk uses live delays, but not before 11:30 p.m.). Changing on one platform takes no time; another platform takes 1 minute, or longer where the timetable says so. The held and the late train stay that late to the end of the run.

## Close entries in this competition

On 27 December 2026 at 11:56 UTC we listed the public entries again: 274, of which 54 carry the tag social-good. We read the 7 that were new since our last count that morning (none is about travel), and the full text of the older ones closest in subject or purpose. The other social-good texts we searched for words on transport, travel and delay, and read the passages found. We went by what the authors write; we did not test their apps.

| Entry | What it does | What it does not do |
|---|---|---|
| [Car-Free Check](https://preview-dcan--car-free-check.amplify.app) | Tells people in Mercer County, New Jersey, whether they can get there by bus or train at a given hour, how long it takes next to driving, and when service stops | Its text says nothing of a late train or of holding one |
| [collegeBusTracking](https://github.com/niranjanhm21/collegeBusTracking) | Shows students where the college bus is, when it should arrive and whether its position is out of date | One bus, with no change to miss. It does not say which earlier bus is safer |
| [Access Rehearsal](https://main.d1jgwojy508694.amplifyapp.com/) | Finds the first step of a guest's visit that fails when a lift is out, and now also asks "Can I get home?" | A made-up venue, with no timetable and no delay |
| [Doorway Rehearsal](https://doorway-rehearsal.amplify.app/) | Shows that one repair may not save a whole evening at a cinema, down to the minute | One made-up cinema, no trains |
| [ED Finder](https://edrouter.johntechnologist.com/) | Adds live driving time to published waiting times and names the emergency department that should see you soonest | By car only. It does not ask what happens if you are late |
| [Kavach](https://kavach.amplify.app), [Wahi Vaada](https://wahi-vaada.amplify.app), [Hang Up](https://hang-up.amplify.app) | Help one person at a bad moment: a scam call as it happens, a job contract, practice for a scam call | Not about travel. All three also work in Hindi; ours is in English only |

A word search of all 274 texts found two entries about public transport: the first two in the table. In the texts we read, we found none that makes a train late and tries holding another, and none that names the train that still gets you there when it runs late, or the night bus when no train is left. We claim no more than that: among the entries we read, on that date.

## Hosting

The site is plain files. It runs on AWS Amplify Hosting at https://main.dxhd9ikc9lrcl.amplifyapp.com, uploaded as a zip of the contents of `dist/`. It is on the AWS free plan, and $0 had been charged as of 26 December 2026, the day we last read the billing page.

| File | Purpose |
|---|---|
| `amplify.yml` | Build settings, used only if a build runs from Git |
| `customHttp.yml` | Response headers. The build copies it to the top level of `dist/` |
| `redirects.json` | The rule that shows `404.html` for an unknown address. It is not read from a zip: set it on the app |
| `amplify.jsonc` | Settings for the other route, Amplify Gen 3. Amplify Hosting does not use it |

To make the zip and try it on your own computer you need Python 3, `unzip` and Chrome. The last line serves the site on this computer with the same headers and error page, checks it and stops. `live.mjs` also takes the live address:

```text
npm ci && npm run build
python3 scripts/pack.py dist site.zip              # stops if a key, private path or source map is inside
mkdir site && unzip -q site.zip -d site
node scripts/serve.mjs site 4400 & sleep 2; node scripts/live.mjs http://localhost:4400 out site; kill $!
```

The checks of the zip, the [deploy log](proof/hosting/deploy.txt) and the [checks on the live address](proof/hosting/live-address.txt) are in [proof/hosting/](proof/hosting/README.md).

## Checked against the published timetables

A separate program, [from_archive.py](tests/last-transfer/from_archive.py), reads each published archive itself, uses no code or file of the app and searches in another way. For each network it answered 120 changes between trains, 60 of them after midnight, and 80 journeys, with every hold from 1 to 5 minutes. BART: 120 of 120 changes and 80 of 80 journeys agree. Boston: 117 of 120 and 80 of 80. In the 3 that differ, the app calls some journeys lost that still work by riding away and back through the station where they began; the app does not count such journeys. The [report](proof/networks/archive.txt) lists them. Repeat it with `npm test`.

For "there by a time" another separate program, [arrive_route.py](tests/last-transfer/arrive_route.py), took 150 journeys for each network from the published archives and answered them hop by hop. In each network 117 have a time between 6 a.m. and 8 p.m. At BART 62 have a change with a minute or less to spare and 91 are at a weekend; in Boston 68 and 74. All 150 of 150 agree in both networks, so there is no failing case to list. [Every journey with its answer](proof/cases/arrive.txt).

For night buses a third separate program, [bus_route.py](tests/last-transfer/bus_route.py), read AC Transit's and the MBTA's archives itself: 160 questions in San Francisco (95 with no bus) and 216 in Boston (117 with none). The number of buses agrees in all 376. The arrival time agrees in 373; in 3 it differs by one minute of walking, which is rounded up. Every bus the app names was found in the archive. [Five journeys from each city, and the counts](proof/cases/bus.txt).

## What was measured

| | Result |
|---|---|
| Cases run | 2,160: every train still running at 12:05 a.m. on four real service days, 1 to 15 minutes late |
| Cases that lose station pairs | 380. One hold restores every pair in 132, some pairs in 60, none in 188: [the full list](proof/cases/failing.md) |
| Second route finder, supplied with the engine | 4,180 of 4,180 pair lists agree, across all 380 cases |
| Holding by rule of thumb | 1,112 of 1,364 holds (82%) bring back no pair with no wait at MacArthur; 80% to 86% at waits of 1, 2, 5 and 10 minutes: [assumptions](proof/cases/benefit.txt) |
| First answer at phone speed | 1.9 s for the control desk and 2.1 s for the train to be on, medians of 5 runs on a shared computer; the page now works out both at once, and earlier builds took 1.4 to 1.7 s for the desk: [setting and limits](proof/hosting/phone.json) |
| "There by a time" at phone speed | 0.6 s for BART and 1.0 s for Boston from the tap on that question to its answer, with the day's file to fetch |

## Limits

- Dana, the night controller in the article, is invented. So is the habit behind the benefit number: see its assumptions.
- One late train is worked out at a time, live or simulated; every other train is taken as on time, except those stuck behind it in Boston.
- Boston: the walk between Park Street and Downtown Crossing, and the Green Line are not in the check, so it can miss a way home. We have tried the live button late at night only a few times. In San Francisco it listed 33 late-night trains at 11:41 p.m. on 26 December 2026, 7 of them late, and 25 at 12:10 a.m., 7 late. In Boston it listed 49 at 12:25 a.m. on 27 December, 33 late.
- Night buses come from the timetable, not from live positions, and walking times are our estimate. In San Francisco only AC Transit is included (East Bay, and its lines to San Francisco), not Muni, SamTrans, VTA or any other company, and only up to the night of 2 April 2027. In both cities the night of 13 March 2027, when the clocks change, has no bus times. A bus that gets there after 5 a.m. is not shown.
- BART's live board does not cover Oakland Airport: at every look on 26 December 2026 (4:21 to 8:33 a.m.) its reply for the airport was empty, and its full list had 49 stations, without the airport. So the live button starts at Coliseum. If you choose the airport, the page says this and you set the delay yourself, as in the first example.
- The live board helps from about 11:30 p.m., when the trains this page covers appear on it. On the morning of 26 December 2026 we compared [the real board](proof/hosting/live-board.txt) with the timetable: 761 of 763 rows matched, among them all 46 late ones, none more than 4 minutes late. We have not used it on a platform during a real delay.
- The wait at MacArthur follows our own rule: a last train waits for the other line's last trains if their riders can board within the set time, and otherwise leaves. No train waits at other stations. BART has [timed last trains at Bay Fair](https://bsky.app/profile/bart.gov/post/3mb5f7flsp22m) on New Year's Eve; we found nothing on a wait there.
- The 2,160 cases and the second route finder's 4,180 lists were worked out with no wait.
- It counts station pairs, never riders. We found no public count of riders on the last trains.
- "Can I still get home?" covers journeys that start after 11:30 p.m.; "there by a time" covers every hour. Both assume only the first train is late. "There by a time" uses the timetable and simulated delays, not the live feeds; on the day itself it leaves out trains that should have left. Asking for a hold does not mean getting one.
- The train to be on is chosen for one late train with every other train on time, for delays up to 15 minutes, by the published timetable. It is not a promise. An evening train before 11:30 p.m. may be safer still.
- It tries one held train at a time, for up to 5 minutes. Trains do not make up time.

## Data and licence

The code is under the [MIT licence](LICENSE). The timetables are not: see [their sources, receipts and terms](public/data/SOURCE.md). To rebuild it you need Python 3 and the archive named there, `google_transit.zip`, which is not in this repository. The import stops if the archive's SHA-256 differs. Boston's archive, named there too, needs one command:

```text
python3 scripts/import_now.py google_transit_20260810-20270108_v06.zip public/data/bart-to-2027-01-10-evening.json bart-now.json
python3 scripts/import_feed.py google_transit.zip public/data/bart-v72.json
python3 scripts/make_evening.py public/data/bart-v72.json public/data/bart-v72-evening.json
python3 scripts/import_net.py MBTA_GTFS.zip public/data/mbta-to-2027-03-31-evening.json 2026-12-26 2027-03-31 23:30:00 Red,Orange,Blue,Mattapan 120
python3 scripts/import_net.py MBTA_GTFS.zip boston-whole.json 2026-12-26 2027-03-31 00:00:00 Red,Orange,Blue,Mattapan 120
python3 scripts/import_day.py public/data src/last-transfer/days.ts bart:bart-now.json:2026-12-26:2027-01-10 bart:public/data/bart-v72.json:2027-01-11:2027-08-08 boston:boston-whole.json:2026-12-26:2027-03-31
python3 scripts/import_bus.py ACTRANSIT_GTFS.zip public/data/bus-bart.json 2026-12-26 2027-04-02 tests/last-transfer/archive/stations-bart.json "AC Transit"
python3 scripts/import_bus.py MBTA_GTFS.zip public/data/bus-boston.json 2026-12-26 2027-03-31 tests/last-transfer/archive/stations-boston.json MBTA
```

Last Transfer is independent and not endorsed by any transit agency.
