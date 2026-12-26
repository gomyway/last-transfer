# Installed AWS Agent Toolkit

Recorded 2026-12-26 UTC, from the installed files.

| Item | Version | Source |
|---|---|---|
| Claude Code | 2.1.358 | |
| AWS CLI (has `aws amplifygen3`) | 2.44.8 | |
| uv | 0.13.7 | |
| Plugin `aws-core@claude-plugins-official` | 1.4.0 | aws/agent-toolkit-for-aws at 720ff5bd032e9278bf8e786d8c80afea182f13cd |
| Skill `aws-amplify`, plugin copy | 3 | in the plugin above |
| Skill `aws-amplify`, project copy (`.claude/skills`) | 3 | aws/agent-toolkit-for-aws main, 554ab0a7d67c5f12181c09873c1cf19afa3b270a |

The two copies of `aws-amplify` are identical (`diff -r`, exit 0). SHA-256 of `SKILL.md`:
`38837c007b7da897c8f87b6e5fddc9a0ae2149aeace2c375c3843be6e60ed1cd`.
The AWS catalog also gives `aws-amplify` as v3 (`aws agent-toolkit get-skill-metadata`).

Instructions followed: https://docs.aws.amazon.com/agent-toolkit/latest/userguide/quick-start.html (read 2026-12-26).

## All skills in aws-core 1.4.0

| Skill | Version in SKILL.md |
|---|---|
| amazon-bedrock | 9 |
| aws-ai-ml | 9 |
| aws-amplify | 3 |
| aws-app-monetization | 1 |
| aws-auth | 1 |
| aws-billing-and-cost-management | 2 |
| aws-cdk-blocks | 1 |
| aws-cdk | 2 |
| aws-cloudformation | 3 |
| aws-compute | 2 |
| aws-containers | 2 |
| aws-database | 3 |
| aws-deployment | 1 |
| aws-emulator | 2 |
| aws-iam | 3 |
| aws-investigation | 1 |
| aws-messaging-and-streaming | 4 |
| aws-networking | 1 |
| aws-observability | 17 |
| aws-sdk-js-v3-usage | 2 |
| aws-sdk-python-usage | none stated |
| aws-sdk-swift-usage | none stated |
| aws-secrets-manager | 2 |
| aws-security | 2 |
| aws-serverless | 8 |
| aws-storage | 2 |
| aws-well-architected-review | 5 |
| launch-with-aws | 5 |
| signing-in-to-aws | none stated |
