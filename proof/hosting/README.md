# The zip for AWS Amplify Hosting, and its checks

Built and tested 2026-12-26 on our own machine from a new clone of the commit "Keep the header on one line on a phone" (0875bc7) with `npm ci`. Later commits only change checks and notes. The local server follows the documented header and error-page rules; it is not Amazon's server. When this was written the zip was not uploaded yet. The [deploy log](deploy.txt) and the [checks on the live address](live-address.txt) are of the version before it, commit 13661cc.

- Zip 314,649 bytes, SHA-256 `971363bdcba990a9042b267cfba9dc00466dfcd315cf90da9b75cc1d5979f8b8`; two builds gave the same zip.
- Sealed test: 168 of 168 fields; 112 of 112 again inside Chrome.
- Sealed wait test (MacArthur): 1,920 of 1,920 fields; 1,600 of 1,600 again inside Chrome. The answers came from the second route finder and were committed before the engine had the rule.
- Unit tests 39 of 39. Site checks 41 of 41. Keyboard and controls 26 of 26. 32 screens at 390 and 1280 pixels, none with a problem (the "timetable failed" screens log the failed download on purpose).
- Rider's side in Chrome: 41 of 41 checks. Desk: 21 of 21. Phone 10 of 10.
- Tonight's trains, live: [31 of 31 checks](tonight.txt) with set clocks and simulated replies from BART. With BART's [real board](live-board.txt): 761 of 763 rows matched to the timetable, among them all 46 that were late.
- First answer at phone speed: 1.4 s, median of 5 (1,403 to 1,482 ms), measured again after the full run, when the machine was less busy: that run gave 1.6 s.

Files: [sealed-test.json](sealed-test.json), [live.json](live.json), [run.txt](run.txt), [controls.txt](controls.txt), [rider.txt](rider.txt), [desk.txt](desk.txt), [phone.json](phone.json), [pack.txt](pack.txt). The rider's side: [390](rider-390.png), [1280](rider-1280.png). Tonight, with a simulated reply: [390](tonight-390.png), [1280](tonight-1280.png).

Pictures: [main at 390](main-390.png), [main at 1280](main-1280.png), [error page at 390](404-390.png), [error page at 1280](404-1280.png).

## One failure in an earlier build

In the first run (commit 4633a7b) the phone check stopped: it could not open "Pick your own". The app was not at fault. A hold scrolls the map into view, and on a busy machine the check clicked while the page was still moving, beside the button. It happened once in 170 traced repeats. The check now waits until the page stands still. The site's files did not change.

## Features that need a server

None. Everything the page does was looked up in `src/`:

| Feature | Where it runs |
|---|---|
| Working out lost journeys and holds, trying other trains, checking on the whole timetable | Web worker in the browser |
| Timetable | Three static JSON files in `data/` |
| How late trains are now | BART's public API, asked by the browser when the visitor presses the button |
| Link to a case | After the `#` in the address; it is never sent to the server |
| Save picture, share, copy link | Canvas, share sheet and clipboard of the browser |
| Unknown address | Static `404.html` and one rule in `redirects.json` |

There are no accounts, stored data or analytics, and the site sets no cookies. The page's policy allows connections to its own address and to api.bart.gov, which is asked only after a press and is sent only the station.
