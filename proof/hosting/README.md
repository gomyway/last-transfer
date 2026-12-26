# The zip for AWS Amplify Hosting, and its checks

Built and tested 2026-12-26, 08:24 to 08:26 UTC, on our own machine. **Nothing was deployed.** The local server follows the documented header and error-page rules; it is not Amazon's server.

- Commit built: `12c7ce78323d083a0788aaf6acdb9d0dae5b92ea`, from a new clone with `npm ci`. Later commits only add these notes.
- Zip: 283,517 bytes, SHA-256 `1549ec301e7b825986750cbc55b1773fe5065e05c28131f3ef6479ee44de93c1`. Two builds from separate clones gave the same zip.

| Check, on the unpacked zip | Result | File |
|---|---|---|
| Sealed test with the engine inside the built worker file | 168 of 168 fields, 12 scenarios | [sealed-test.json](sealed-test.json) |
| The same questions asked in Chrome, where the page's worker can be asked them | 112 of 112 fields, 8 scenarios | same file |
| One real input at 390 and 1280 pixels, error page, headers, same bytes, console | 34 of 34 | [live.json](live.json) |
| Unit tests, type check | 23 of 23, no type errors | [run.txt](run.txt) |
| Keyboard and controls | 24 of 24 | [run.txt](run.txt) |
| 14 states at two widths: contrast, tap size, overflow, console | 28 of 28; the only console message is in the state where the download is cut on purpose | [run.txt](run.txt) |
| Phone speed | 10 of 10, first answer 1.4 s (median of 5) | [phone.json](phone.json) |
| Keys, private paths, source maps, e-mail addresses, private words | none in 11 files; five planted ones were each caught | [pack.txt](pack.txt) |

Pictures: [main at 390](main-390.png), [main at 1280](main-1280.png), [error page at 390](404-390.png), [error page at 1280](404-1280.png).

## One failure on the way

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
