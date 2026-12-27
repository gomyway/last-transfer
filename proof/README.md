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
| 08:10 to 08:14 | Skill used for `amplify.yml`: excerpt of the raw session log | [skill-session-3.txt](skill-session-3.txt) |
| | The zip, tested as unpacked: file list, checks, sealed test field by field, screenshots | [hosting/](hosting/README.md) |
| 09:58, 10:59, 15:22, 17:06, 18:29, 19:05, 20:50, 22:16; 27 December, three more | Eleven zip uploads to AWS Amplify Hosting | [hosting/deploy.txt](hosting/deploy.txt) |
| 27 December, 07:17 to 07:30 | Checks on the live address, build ffdfa79, without a login | [hosting/live-address.txt](hosting/live-address.txt) |

The skill recommends Gen 3; choosing Amplify Hosting was our decision. From the skill came the shape of `amplify.yml` (without its backend phase, because this app has no backend) and `dist` as the output folder. It does not cover uploading a zip to Hosting, `customHttp.yml` or redirect rules. Those come from the Amplify Hosting User Guide: [manual deploys](https://docs.aws.amazon.com/amplify/hosting/userguide/manual-deploys.html), [custom headers](https://docs.aws.amazon.com/amplify/hosting/userguide/setting-custom-headers.html), [redirect examples](https://docs.aws.amazon.com/amplify/hosting/userguide/redirect-rewrite-examples.html).

## Commit hashes in the logs

A private e-mail address was removed from the history on 26 December 2026, which gave the commits before 1ec3b85 new hashes; dates, messages and files stayed the same. Session excerpts and terminal logs are left word for word, so a hash inside them can be one from before. Find the commit by its message.
