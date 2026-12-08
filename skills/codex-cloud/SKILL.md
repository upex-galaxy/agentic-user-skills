---
name: codex-cloud
description: 'Codex Cloud (chatgpt.com/codex): create and publish a cloud environment for a GitHub repo, set the install script, variables, internet allowlist, SSH and privacy, run a task from the web app, read the result, and the known gap that the Codex CLI cannot see the environment. Use for: "Codex cloud", "Codex environment", "codex cloud exec", "run it in Codex in the cloud", "cloud environment for Codex", "variables in Codex cloud". Not for: Claude Code cloud (`claude-cloud`), Antigravity (`antigravity-cloud`), choosing between clouds (`agent-cloud`), a local Codex run, putting secrets in the environment without the person''s yes. Spanish triggers: "Codex en la nube", "entorno de Codex", "variables en Codex cloud".'
license: MIT
metadata:
  author: UPEX Galaxy
---

# codex-cloud: Codex tasks on OpenAI's cloud

A Codex Cloud task runs on an OpenAI container built from an **environment** (repo, install script, variables, network rules). Your machine only coordinates. Everything below was measured on 2026-12-07 with a ChatGPT Team workspace on two repos (a small test repo, a Next.js webapp, a Bun/Next.js TMS). The UI changes often: labels may differ, so read the screen before clicking. Anything not measured is marked **not verified**.

> **Gap: the Codex CLI cannot see environments created in the web app.** `codex cloud exec --env <id | uuid | name>` failed with `no cloud environments are available for this workspace` and `codex cloud list --json` stayed empty even after a web run (`codex-cli 0.174.0`, ChatGPT login, plan `team`, two organizations on the token). Suspected causes, none verified: the CLI reads a legacy environments API while the new app stores "environment-configs"; the environment lives in another workspace than the CLI token targets. So: **run tasks from the web app (chatgpt.com/codex)**. Re-test `codex cloud exec` after a CLI upgrade before building any automation on it.

## Required setup

1. A browser profile logged into the ChatGPT account that owns the Codex workspace, by hand (the agent never types credentials). With Playwright, use a dedicated persistent profile (`playwright-profiles` skill); headed Chrome worked.
2. GitHub connected to ChatGPT **by the person**. The authorization measured was **account-wide**: the environment picker listed every repo of the account, not only the ticked one. Tell the person to narrow it on GitHub (Settings > Applications > Configure > "Only select repositories") before real work on a production repo.
3. Use the account sparingly in the browser: open the profile to create or change an environment, not to poll results.

## 1. Create the environment (about 70 s)

1. Composer chip > "Work in" menu > Cloud > submenu > **Create environment** (dialog "Create a cloud environment"; connection `github_connector`).
2. Tick only the repo you need, then Get started. Codex runs an **onboarding chat** that installs and tests the repo and writes its own install script and a start skill. Measured: 49 s (empty repo), 3m49s (Bun TMS), 4m48s (webapp with 5,471 tests).
3. Let Codex write the install script. The 95-line Claude setup script was not pasted and was not needed.
4. Click **Save and publish** (about 20 s, "Environment published"). It publishes straight away, with no review screen first, so check the settings below **right after** and fix them.

If publishing is blocked by "Needs attention", a variable the onboarding expected is still empty ("Missing"). Delete that empty row, or fill it, then publish again.

## 2. Settings to check after publishing

| Setting | Default seen | Do |
|---|---|---|
| Public internet access | OFF | Keep OFF. Setup phase always has internet; the agent phase does not |
| Package manager domains | ON | Keep ON |
| Additional allowed domains | none, or what onboarding added | Add the hosts the task needs (the staging API, `github.com`, your test site). Copying another cloud's list copies its hosts too: check none is a production host you do not want reached |
| **SSH access** | **ON** | **Turn OFF** unless needed |
| HTTP previews, HTTP secrets | none | Leave none |
| Privacy, "Who can use" | Only me | Keep Only me when variables hold credentials |

## 3. Variables

Dialog "Manage environment variables". Facts measured:

- Type "Environment" is readable by the agent. Type "Secret" is removed before the agent runs: use it for values the agent must not read; not used on the TMS because its QA runs need them.
- Names starting with `BASH_` are rejected ("This key is reserved by the platform"). Drop them: they only tune Claude Code.
- This dialog shows values **in plain text**, unlike the list view, which masks them. Never screenshot it; check with the masked list or by names.
- Variables copied from a Claude environment by clipboard (8 on the webapp, 11 on the TMS, `BASH_*` dropped) all moved; none were lost.

**Secrets route.** The agent never reads a real `.env` and never prints values. Copy the `NAME=value` lines to the clipboard (`pbcopy` on macOS; `wl-copy`/`xclip` on Linux and `clip` on Windows, untested), say only the names and the count, and the person pastes with their own paste key. Details of the route and of the 1Password service-account option are in the `claude-cloud` skill (`references/environment-variables.md`). If a plain variable carries a 1Password service-account token, it is readable by the agent: read-only, development scope, never production.

If the draft expects a variable you do not have (for example a staging anon key), the authenticated flows are **unverified** until it is added; say so in the report.

## 4. Run a task and read the result

1. New chat in the web app, pick the environment, send the prompt. Permission mode showed "Approve for me"; no approval was asked on read-only prompts.
2. Read the **Changes** panel: `+0 -0` and "Branch unavailable" means nothing changed. A change task produces a branch or PR from the same panel.
3. Measured times for a read-only review prompt: 43 s to 2m08s of "Worked for" (50 s on the TMS, 2m08s on the webapp); add about 15 s wall clock.
4. Harvest only light results: the answer text, the diff, the PR. Heavy files do not come back to the local machine.
5. Verify cited file and line numbers against a fresh clone before acting: in the smoke runs all five cited risks matched, but the model also described files the prompt assumed existed (it reported they were missing). The agent was honest about gaps.

## 5. Quota

No usage meter was found in the new Codex app and the CLI has no usage command: **not measured**. Heavy tasks may stop early; split them and watch for the limit message.

## Traps (measured)

- The onboarding agent works against the repo's default branch (it ran against the production `main` of the webapp: read, install, tests, local dev server only, tree clean). Pick a non-production repo or branch for first runs.
- Anonymous pages of a Next.js app returned 500 without the backend variables; only a loopback placeholder made them work. A setup without variables verifies unit tests, not the live site.
- A screenshot of a review card or variables dialog can leak value starts. Take screenshots of lists, not of dialogs with values.
- Plain-variable credentials are readable by whoever can use the environment. "Only me" limits that to the owner.
- Mobile use of the web app: **not verified**.
- `codex cloud` CLI: see the gap at the top.
