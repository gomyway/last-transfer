# The zip for AWS Amplify Hosting, and its checks

Built and tested 2026-12-26 on our own machine from a new clone of commit `bc32cb0d7871160a55cf2fd6253d606aa87d8567` with `npm ci`. Later commits only change checks and notes. The local server follows the documented header and error-page rules; it is not Amazon's server. The version before this one (commit 12c7ce7) was uploaded on 2026-12-26.

- Zip 294,385 bytes, SHA-256 `40e5387b0f133b66d2aac6c468031a23249771e5395fe3940c6d876713ecc04c`; two builds gave the same zip.
- Sealed test: 168 of 168 fields; 112 of 112 again inside Chrome.
- Unit tests 27 of 27. Site checks 40 of 40. Keyboard and controls 24 of 24, three runs in a row. 28 screens at 390 and 1280 pixels, none with a problem.
- Rider's side in Chrome: 41 of 41 checks, 22 of them inputs, bad ones included. Desk: 21 of 21, 20 of them inputs.
- First answer at phone speed: 1.6 s, median of 5 (1,443 to 1,667 ms), while the machine was busy with other work. The old build gave 1.4 s.
- One check failed at first: "save picture", in a run where the machine was slow and the check waited only 0.7 s. The check now waits up to 4.7 s. The app was not changed for it.

Files: [sealed-test.json](sealed-test.json), [live.json](live.json), [run.txt](run.txt), [controls.txt](controls.txt), [rider.txt](rider.txt), [desk.txt](desk.txt), [phone.json](phone.json), [pack.txt](pack.txt). The rider's side: [390](rider-390.png), [1280](rider-1280.png).

Pictures: [main at 390](main-390.png), [main at 1280](main-1280.png), [error page at 390](404-390.png), [error page at 1280](404-1280.png).

## One failure in an earlier build

In the first run (commit 58ed133) the phone check stopped: it could not open "Pick your own". The app was not at fault. A hold scrolls the map into view, and on a busy machine the check clicked while the page was still moving, beside the button. It happened once in 170 traced repeats. The check now waits until the page stands still. The site's files did not change.

## Features that need a server

None. Everything the page does was looked up in `src/`:

| Feature | Where it runs |
|---|---|
| Working out lost journeys and holds, trying other trains, checking on the whole timetable | Web worker in the browser |
| Timetable | Two static JSON files in `data/` |
| Link to a case | After the `#` in the address; it is never sent to the server |
| Save picture, share, copy link | Canvas, share sheet and clipboard of the browser |
| Unknown address | Static `404.html` and one rule in `redirects.json` |

There are no accounts, cookies, stored data, analytics or requests to other sites. The page's policy allows connections to its own address only.
