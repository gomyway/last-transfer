# The zip for AWS Amplify Hosting, and its checks

Built and tested 2026-12-26 on our own machine from a new clone of the commit "Let the visitor set how long the last trains wait at MacArthur" with `npm ci`. Later commits only change checks and notes. The local server follows the documented header and error-page rules; it is not Amazon's server. This zip is live at https://main.dxhd9ikc9lrcl.amplifyapp.com since 2026-12-26 10:59 UTC: [deploy log](deploy.txt), [checks on the live address](live-address.txt).

- Zip 297,574 bytes, SHA-256 `ea48dffb6887467205ef25d0c37abbbde6bb4513707cd8f2f48610b46c648f7b`; two builds gave the same zip.
- Sealed test: 168 of 168 fields; 112 of 112 again inside Chrome.
- Sealed wait test (MacArthur): 1,920 of 1,920 fields; 1,600 of 1,600 again inside Chrome. The answers came from the second route finder and were committed before the engine had the rule.
- Unit tests 32 of 32. Site checks 40 of 40. Keyboard and controls 26 of 26. 32 screens at 390 and 1280 pixels, none with a problem (the "timetable failed" screens log the failed download on purpose).
- Rider's side in Chrome: 41 of 41 checks. Desk: 21 of 21. Phone 10 of 10.
- First answer at phone speed: 1.4 s, median of 5 (1,403 to 1,449 ms).

Files: [sealed-test.json](sealed-test.json), [live.json](live.json), [run.txt](run.txt), [controls.txt](controls.txt), [rider.txt](rider.txt), [desk.txt](desk.txt), [phone.json](phone.json), [pack.txt](pack.txt). The rider's side: [390](rider-390.png), [1280](rider-1280.png).

Pictures: [main at 390](main-390.png), [main at 1280](main-1280.png), [error page at 390](404-390.png), [error page at 1280](404-1280.png).

## One failure in an earlier build

In the first run (commit 4633a7b) the phone check stopped: it could not open "Pick your own". The app was not at fault. A hold scrolls the map into view, and on a busy machine the check clicked while the page was still moving, beside the button. It happened once in 170 traced repeats. The check now waits until the page stands still. The site's files did not change.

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
