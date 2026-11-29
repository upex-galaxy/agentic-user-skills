---
name: playwright-profiles
description: "Use with `playwright-cli` when browser authentication must persist across runs. Distinguishes the CLI working directory, named browser session and on-disk browser profile; guides authorized account isolation, human login, headed/headless use and safe worker handoffs without exposing cookies or credentials."
license: MIT
metadata:
  author: UPEX Galaxy
---

# Persistent browser profiles with `playwright-cli`

Use this skill before the first browser command whenever an account or authenticated state is involved. `/playwright-cli` remains the source for command syntax; this skill decides where state belongs and who may use it.

## Keep the three locations separate

| Term | What it identifies | What it does not do |
|---|---|---|
| **Working directory** | The repository directory from which `playwright-cli` commands run. The CLI may scope its session namespace to this directory. Keep a session's commands in the same repository/worktree where it was opened. | It is not the browser profile and does not make an account session persist. |
| **Browser session** | The runtime handle selected with `-s=<name>`. It selects a browser session for commands and lets independent sessions use separate contexts. | Its name alone does not preserve login between runs. |
| **Browser profile** | The directory selected with `--profile=<path>`. It stores browser user data, including authentication state, across browser runs. | It is not safe to commit, copy into a repo, inspect, or share as an ordinary artifact. |

Prefer an explicit, absolute profile path outside the repository. Use a stable neutral name such as `<service>-<environment>-<role>` and reuse it only for that same authorized account and purpose. Separate accounts, environments, and permission roles into separate profiles. Do not use `--persistent` as a substitute for a managed profile: it creates CLI-managed persistent data that is harder to inventory and clean up.

```bash
PROFILE="$HOME/.local/share/playwright-profiles/<service>-<environment>-<role>"
playwright-cli -s=<session-name> open <authorized-url> --profile="$PROFILE" --browser=chrome
```

Keep `PROFILE` and `<session-name>` distinct in notes and handoffs. The session can be disposable while the profile remains stable. Close the named session when finished so the browser can flush its state; do not use `kill-all` to clean up one session.

## Confirm access and isolate it

Before opening a profile, confirm that the user or project authorized this account and target. Use only the least-privileged account needed for the task. A signed-in account can bypass permission checks and make a result appear valid for the wrong role; verify the active role through the site's visible UI before drawing conclusions.

Never point two concurrent browsers, agents, or tools at the same profile. Treat a persistent profile as a single-writer resource. A session can have its own isolated context while still sharing the same persistent profile directory; do not assume that separate `-s` names make concurrent access to that directory safe.

Do not inspect, print, export, copy, or commit profile contents, cookies, storage state, browser databases, or credential values. Do not save `state-save` output to the repository. Profile paths and names may identify access too; share them only with an authorized executor that needs them.

## Human login and browser mode

**Headless** is the default. Open **headed** (`--headed`) in these cases:

- the user needs to complete or approve a login;
- the user explicitly asks to pair on the visible browser;
- the profile's [launch note](#launch-notes) says `headed`;
- anti-bot protection blocked a headless launch.

For a login, tell the user which service is open and wait for them to enter credentials themselves. Never ask for, type, or store passwords, one-time codes, or recovery codes.

After the user finishes login, close the headed session normally. Reopen the same profile in the mode its launch note gives, or headless without a note. If login is missing or expired, stop the authenticated task and request human login; do not probe alternate accounts, reuse another role's profile, or work around access controls. Do not attach to the user's everyday browser unless they explicitly request it and the relevant browser skill documents that flow.

## Launch notes

Which profile needs a visible window differs per machine, so that knowledge lives on the machine and this skill lists no profiles. Each note is a sidecar file next to the profile folder, `<profile-dir>.launch.json`: a sibling of the folder, never inside it.

```json
{ "mode": "headed", "reason": "bot challenge (HTTP 403) in headless", "observed": "2026-11-29" }
```

| Key | Value |
|---|---|
| `mode` | `headed` or `headless` |
| `reason` | The symptom, with no account data, URLs with ids, or secrets |
| `observed` | The date it was seen, `YYYY-MM-DD` |

Before opening a profile, read its note if present and obey its `mode`. A human login is always headed.

A **block** is anti-bot protection stopping a headless launch, such as a "Just a moment..." challenge page or an HTTP 403 from that protection. When a headless launch is blocked:

1. Close that session normally.
2. Reopen the **same** profile headed.
3. If the page loads, write the note so the next session starts headed.

A challenge that persists headed means stop and ask the human. Do not solve captchas or work around access controls.

An expired login is not a block: follow the human login flow above and write no note.

The machine can also carry a one-line global instruction pointing to these notes, so sessions that never load this skill still obey them. For example: `Before opening a browser profile, read <profile-dir>.launch.json if present and obey its mode.`

## Safe handoff to workers

- The coordinator keeps ownership of the persistent profile and serializes browser use. Do not dispatch two workers against the same profile, even if they have different session names.
- Give a worker only the task, allowed origin and account/role label, working directory, and the exact browser-session procedure it needs. Do not pass credentials, cookies, storage-state files, profile archives, or browser database files.
- If the worker must use the authenticated account, dispatch one authorized worker at a time and explicitly authorize use of that profile for that task. The worker reads the [launch note](#launch-notes), opens its own named session in that mode, writes the note if a block calls for it, closes the session, then reports completion before another executor uses the profile.
- Prefer having the coordinator perform authenticated actions and give workers sanitized findings or screenshots with personal data removed. For parallel work, provision distinct least-privilege accounts and profiles rather than cloning one profile.
- Workers must not create, refresh, or overwrite authentication state unless the human login flow is part of the task and explicitly authorized.

## Quick procedure

1. Confirm authorization, account role, target origin, repository working directory, and whether another process is using the profile.
2. Choose a dedicated profile path outside the repository and a unique session name.
3. Read `<profile-dir>.launch.json` if present.
4. If login is needed, open headed and let the human log in. Otherwise open in the note's mode, headless without a note. If headless is blocked, follow [Launch notes](#launch-notes).
5. Verify the visible account/role and that the resulting page is the intended origin before acting.
6. Perform only the authorized task, then close the named session normally.
7. Report the profile label, the outcome, and any launch note you wrote, never profile contents or authentication material.

For vendor-specific flags and lifecycle commands, load `/playwright-cli` and its session-management/storage-state references. Do not duplicate or modify that vendor skill.
