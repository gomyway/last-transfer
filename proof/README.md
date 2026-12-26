# Proof: AWS Agent Toolkit and its Amplify skill

All times are UTC, 2026-12-26. Private paths and one personal name are replaced in these files.

| When | What | File |
|---|---|---|
| 04:46 | Plugin aws-core 1.4.0 installed in Claude Code | [install-plugin.txt](install-plugin.txt) |
| 04:47 to 04:48 | Skill aws-amplify (version 3) added to the project | [install-skill.txt](install-skill.txt) |
| | Versions of everything installed | [installed-skills.md](installed-skills.md) |
| | Picture made from the two install logs, shortened | [install.png](install.png) |
| 04:54 | Skill loaded, its files read, skeleton made | [skill-session.txt](skill-session.txt), [picture](skill-session.png) |
| 04:54 | Full output of the skeleton commands | [scaffold.txt](scaffold.txt) |
| | What the skill answered | [skill-answer.md](skill-answer.md) |

Instructions followed: https://docs.aws.amazon.com/agent-toolkit/latest/userguide/quick-start.html

The repository's first commit (README only, 00:30) was made before the install. Every file added after it came after the skill was loaded.

## The working app

| When | What | File |
|---|---|---|
| 05:07 to 05:08 | Skill used for the app build: output folder, response headers, upload exclusions | [skill-session-2.txt](skill-session-2.txt) |
| 05:14 to 05:26 | 2,160 real cases, cross-check and phone-speed run | [cases/](cases/README.md) |

What the skill's answer changed, in commit d33b26f: the Vite build goes to `dist` with no adapter; the content security policy is a meta tag in the page, because `amplify.jsonc` cannot set headers for a static site; `.amplifyignore` keeps `proof/` and `tests/` out of the upload.

## Hosting files

| When | What | File |
|---|---|---|
| 08:10 | Skill used for `amplify.yml`. What it does not cover (a zip upload, headers, redirects) is listed with the source used instead | [skill-session-3.txt](skill-session-3.txt) |
| | The zip, tested as unpacked: file list, checks, sealed test field by field, screenshots | [hosting/](hosting/README.md) |
| 09:58, 10:59 | Two zip uploads to AWS Amplify Hosting | [hosting/deploy.txt](hosting/deploy.txt) |
| 11:07 to 11:08 | Checks on the live address | [hosting/live-address.txt](hosting/live-address.txt) |

## Commit hashes, old and new

A private e-mail address was removed from the history; dates, messages and files are the same. Session excerpts and terminal logs are left as they were; only the commit line of hosting/run.txt was changed to the new hash.

| Old | New | Commit |
|---|---|---|
| 30cf359 | 2007283 | Add README |
| aca0e21 | 9c69d41 | Add empty Gen 3 skeleton from aws-amplify skill: local init |
| e4f0cc3 | d33b26f | Build the working core of Last Transfer |
| fa14d3b | ceb51c2 | Name the commit that used the skill in the proof log |
| 6a0b398 | 79a26ca | Design: stations go dark and light up with the hold; correct LT-07 and LT-10 to the sealed inputs |
| 58ed133 | 4633a7b | Prepare for AWS Amplify Hosting: build settings, headers, error page, zip and its checks |
| 12c7ce7 | 5578ca0 | Phone check: wait for the page to stop scrolling before the next click |
| b5efb1d | 0737acb | Add the checks of the Amplify Hosting zip |
| a04ecf5 | d006a92 | Add the rider's side: can I still get home, where it breaks, and what to ask for |
| 7417180 | ef68f50 | Show the focus ring on the date field's calendar button; follow the longer tab order in the check |
| b01ad3e | 6d094f0 | Do not hand a date that does not exist to the date field; add the desk input check |
| 6ebe3fd | e9cb043 | Fetch the rider's side after the first answer, so that answer stays as fast as before |
| bc32cb0 | 874c710 | Keep the journey's lamps under the bottom line |
| 8419c96 | 96432db | Proof of the build with the rider's side; let the picture check wait on a busy machine |
| f00fdaa | be8f45a | Add a sealed test for the wait at MacArthur, answered by the second route finder before the engine knows the rule |
| f479f06 | 13661cc | Let the visitor set how long the last trains wait at MacArthur, show every wait, and use a headline that holds at each |
| c7fc989 | f2251fd | Proof of the build with the wait at MacArthur |
