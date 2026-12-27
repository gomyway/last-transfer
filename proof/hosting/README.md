# The zip for AWS Amplify Hosting, and its checks

Built and tested 2026-12-27 on our own machine from a new clone of commit f09a06d, with BART and Boston. Later commits only change notes and proof. The local server follows the documented header and error-page rules; it is not Amazon's server. This zip is live since 2026-12-27, 04:58 UTC: [deploy log](deploy.txt), upload 10, and [checks on the live address](live-address.txt). On the same day a clean container, with no login of ours, built the same zip again, byte for byte.

- Zip 373,590 bytes, SHA-256 `ce2703898a8f9bbfc602f98f5a518b386e3a753ee1d18172433bcc59955df84e`; two builds gave the same zip.
- Sealed test: 168 of 168 fields; 112 of 112 again inside Chrome. Sealed wait test (MacArthur): 1,920 of 1,920; 1,600 of 1,600 inside Chrome.
- Against the two published archives: [237 of 240 changes and 160 of 160 journeys agree](../networks/archive.txt); the 3 that differ are explained there.
- Unit tests 62 of 62. Site checks 40 of 40. Keyboard and controls 20. Desk 35. Rider's side 53. Live delays 70, with set clocks and replies, and with the real feeds. 32 screens at 390 and 1280 pixels, none with a problem (the "timetable failed" screens log the failed download on purpose).
- The main example on both networks at both widths: [64 of 64](../networks/check.json), with pictures: BART at [390](../networks/bart-390.png) and [1280](../networks/bart-1280.png), Boston at [390](../networks/boston-390.png) and [1280](../networks/boston-1280.png), Boston with [real live delays](../networks/boston-live-1280.png).
- At phone speed, medians of 5 on a shared computer: the control desk's answer after 1.7 s, the train to be on after 2.0 s.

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
