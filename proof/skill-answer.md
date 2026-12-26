# What the aws-amplify skill answered

Written by the agent from the loaded skill (version 3), just after the scaffold commands ran in the same session. File names are the skill's own files.

1. **Gen 3 or Gen 2?** Gen 3. The repository has no `amplify.jsonc` and no Gen 2 or Gen 1 marker files, and for "nothing, or no project" the skill's default is Gen 3 (`SKILL.md`, "Gen 3 or Gen 2: Decide First"). The skill's default also includes a database and sign-in; they were left out because only an empty frontend was wanted.
2. **What does `amplify.jsonc` need for a static site with a build?** A `name`, and a `deploy` block with `install`, `build` and `output_directory` (`references/core-app.md`, "Key fields"). A plain HTML site with no `package.json` gets no `deploy` block, so a real build step needs a `package.json` (`references/getting-started.md`, "Framework Adapters").
3. **What works offline?** `aws amplifygen3 local init` writes `amplify.jsonc` and makes no Docker calls (`references/backend-local-setup.md`). It makes no cloud resources (`local init help`).
4. **What needs AWS sign-in?** `app list` (the credential check), `create`, `deploy` and `app edit --git` (`references/getting-started.md`, Steps 1 to 4). None of these was done; `app list` was run and answered "AWS credentials not found", exit 253.
