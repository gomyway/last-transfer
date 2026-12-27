# The zip for AWS Amplify Hosting, and its checks

Built and tested 2026-12-27 on our own machine from a new clone of commit ffdfa79, which adds "there by a time". Later commits only change notes and proof. The local server follows the documented header and error-page rules; it is not Amazon's server. When this was written the zip was not uploaded yet; the [deploy log](deploy.txt) and the [checks on the live address](live-address.txt) end with the build before it, f09a06d.

- Zip 1,989,510 bytes, SHA-256 `6a5d8e0818daa866dd80a2ad098dae11f90afb9313c5f2db9ca839c4e7b21630`; two builds gave the same zip.
- Sealed test: 168 of 168 fields; 112 of 112 again inside Chrome. Sealed wait test (MacArthur): 1,920 of 1,920; 1,600 of 1,600 inside Chrome.
- Against the two published archives: [237 of 240 changes and 160 of 160 journeys agree](../networks/archive.txt); the 3 that differ are explained there.
- Unit tests 67 of 67. Site checks 57 of 57. Keyboard and controls 21. Desk 35. Rider's side 53. Live delays 70, with set clocks and replies, and with the real feeds. 32 screens at 390 and 1280 pixels, none with a problem (the "timetable failed" screens log the failed download on purpose).
- "There by a time" on both networks at both widths: [64 of 64](arrive.txt), among them 109 journeys compared with the published timetables and the count of visible elements. Pictures: BART at [390](by-bart-390.png) and [1280](by-bart-1280.png), Boston at [390](by-boston-390.png) and [1280](by-boston-1280.png). All 300 journeys are compared in the unit tests: [list](../cases/arrive.txt).
- The main example on both networks at both widths: [64 of 64](../networks/check.json), with pictures: BART at [390](../networks/bart-390.png) and [1280](../networks/bart-1280.png), Boston at [390](../networks/boston-390.png) and [1280](../networks/boston-1280.png), Boston with [real live delays](../networks/boston-live-1280.png).
- At phone speed, medians of 5 on a shared computer: the control desk's answer after 1.7 s, the train to be on after 1.9 s, "there by a time" 0.6 s (BART) and 0.9 s (Boston) after the press.

Files: [sealed-test.json](sealed-test.json), [live.json](live.json), [run.txt](run.txt), [controls.txt](controls.txt), [rider.txt](rider.txt), [desk.txt](desk.txt), [phone.json](phone.json), [pack.txt](pack.txt). From build 8379fb2: the rider's side [390](rider-390.png), [1280](rider-1280.png). Tonight at Coliseum, with a changed reply: [390](tonight-390.png), [1280](tonight-1280.png). The airport, which the board does not cover: [390](airport-390.png), [1280](airport-1280.png).

Pictures of an earlier build (8379fb2): [main at 390](main-390.png), [main at 1280](main-1280.png). From the live address, build 8379fb2: [error page at 390](404-390.png), [error page at 1280](404-1280.png).

## One failure in an earlier build

In the first run (commit 4633a7b) the phone check stopped: it could not open "Pick your own". The app was not at fault. A hold scrolls the map into view, and on a busy machine the check clicked while the page was still moving, beside the button. It happened once in 170 traced repeats. The check now waits until the page stands still. The site's files did not change.

## Features that need a server

None. Everything the page does was looked up in `src/`:

| Feature | Where it runs |
|---|---|
| Working out lost journeys and holds, trying other trains | Web worker in the browser |
| Timetable | Static JSON files in `data/` |
| How late trains are now | The public feeds of BART and the MBTA, asked by the browser when the visitor presses the button |
| Link to a case | After the `#` in the address; it is never sent to the server |
| Save picture, share, copy link | Canvas, share sheet and clipboard of the browser |
| Unknown address | Static `404.html` and one rule in `redirects.json` |

There are no accounts, stored data or analytics, and the site sets no cookies. The page's policy allows connections to its own address and to api.bart.gov and api-v3.mbta.com, which are asked only after a press and are sent only the station or the lines.
