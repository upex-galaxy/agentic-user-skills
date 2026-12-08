---
name: antigravity-cloud
description: 'Antigravity Remote (antigravity.google.com and `agy --remote-agent`): create a Remote project for a GitHub repo, set its setup script and per-project variables, run a task with the Neon (Gemini) model, check quota with `agy usage`, read the result. Use for: "Antigravity cloud", "Antigravity Remote", "agy --remote-agent", "Neon in the cloud", "agy usage", "variables in Antigravity remote". Not for: Claude Code cloud (`claude-cloud`), Codex Cloud (`codex-cloud`), choosing between clouds (`agent-cloud`), a local `agy` session, putting secrets in a project without the person''s yes. Spanish triggers: "Antigravity en la nube", "proyecto remoto de Antigravity", "cuota de Neon".'
license: MIT
metadata:
  author: UPEX Galaxy
---

# antigravity-cloud: Antigravity Remote tasks

An Antigravity Remote project runs the agent in a remote workspace (`/home/antigravity/<org>/<repo>`) built from a GitHub repo, a setup script and variables. The model is **Gemini 4 Neon (High)**, close to Opus in strength. Measured on 2026-12-07 on three repos with a personal Google AI Pro account. The UI changes: read the screen before clicking. Anything not measured is marked **not verified**.

> **No unattended launch.** `agy --remote-agent --project "<org>/<repo>" --print "<prompt>"` fails at once with `error: --remote-agent does not support --print yet`. Launch interactively in a terminal (a trust-folder prompt appears for the working folder; answer Yes), or use the web app. Re-test `--print` after an `agy` upgrade before writing automation.

## Required setup

1. A browser profile logged into the Google account that owns the Antigravity plan, by hand (the agent never types credentials). Google did not block a Playwright Chrome login; headed Chrome, dedicated profile (`playwright-profiles` skill). The `agy` CLI banner shows which plan it uses.
2. GitHub connected to Antigravity **by the person**. The repo list showed every repo of the account (account-wide), so tell the person to narrow it on GitHub before real work on a production repo.
3. `agy` on PATH. Check the account and quota first: `agy usage --json`.

## 1. Quota first (Neon is limited)

Neon has a 5-hour and a weekly window in the **Gemini group**, separate from the Claude/GPT group. A remote run spends the Gemini group. Measured per run:

| Task | Weekly | 5-hour |
|---|---|---|
| Small repo, read-only review | -2 points | -2 |
| Bun TMS review (setup + Chromium install) | -3 | -3 |
| Next.js webapp review (first environment build) | -2 | -7 |

Run `agy usage --json` before and after, and do not spend Neon without need when the weekly meter is low (it was 36% to 41% at the time). The exact JSON field names were not recorded: read them from the output.

## 2. Create the project

Web app: Create Project > Add Resource > GitHub > tick only the repo > Add > Next. The project takes the repo name automatically (`<org>/<repo>`; no naming screen appeared). Settings has three levels:

| Level | What it holds | Note |
|---|---|---|
| Environment (global) | network secrets and variables for **all** remote environments | Do not use it if another project of the account is production: it would inherit them |
| Projects > `<project>` | setup script, network secrets, environment variables, resources, delete | Use this one |
| General > Network access rules | allowed and denied URLs, permission preset | No per-project internet switch exists |

## 3. Setup script

Write a short bash script in the project's settings: install Bun only if missing (the remote image may not have it), then the repo's frozen install, then anything else the task needs (`npx -y playwright install --with-deps chromium` for browser tests). Keep **values out of the script**: do not write a `.env` from variables into a repo file. The first run builds the environment and is slow (235 s for the Bun TMS, 506 s for the webapp, against 79 s on a repo with nothing to install); later runs skip that.

## 4. Variables (no .env paste)

Per-project "Environment variables": code in the remote environment can read them; values hide after saving. "Paste .env" parses only the **first line**, so add them **one at a time**. How the 8 to 11 variables were loaded: a script that kept values in memory only, took each `NAME=value` from the clipboard, added the row and printed names only (clipboard cleared after). Do the same, or have the person add them by hand. Skip `BASH_*` names (they tune Claude Code only).

Clipboard commands: `pbcopy` and `pbpaste` on macOS, `wl-copy`/`wl-paste` or `xclip` on Linux, `clip` and PowerShell `Get-Clipboard` on Windows (non-macOS untested). Say only names and counts in chat; the secrets route and the 1Password service-account option are in `claude-cloud` (`references/environment-variables.md`). A "network secret" is injected by the proxy only on allowed hosts and never exposed to the agent: prefer it for API keys that travel in a header.

SSH and privacy settings do not exist in Antigravity Remote (projects belong to the Google account).

## 5. Run and read

1. From a terminal: `agy --remote-agent --project "<org>/<repo>"`, then type the prompt. Shift+Tab cycles modes (default, accept-edits, plan); there was no literal "Request review" label. The web composer defaulted to **Turbo** (always proceed): lower it when a task could change things.
2. Measured wall clock for a read-only review: 79 s (agent time 19 s) on the small repo, about 235 s and 506 s on the first runs of the TMS and the webapp.
3. Read the result in the web app: Overview, **Review** (diff; "No changes to review" means nothing changed), Files. The conversation is visible from the same page on a phone (not opened on a phone: **not verified**).
4. Harvest only light results (answer, diff, PR). Verify cited files and lines against a fresh clone: in the smoke runs they matched, with slightly more detail than Codex.

## Traps (measured)

- No `--print`: do not write a script that expects one-shot output.
- The Environment (global) screen applies to every project: put production-risk variables only in the project that needs them.
- Network control is global only: the allowlist copied to Claude and Codex is **not** replicated here; check General > Network access rules before a task that must stay offline or reach one host.
- Plain variables are readable by the agent; the Google account is the only access boundary.
- The first run on a project is slow and expensive in the 5-hour meter; run one small pilot before a batch.
- Authenticated staging flows depend on variables you add: if a key is missing say "unverified" in the report.
