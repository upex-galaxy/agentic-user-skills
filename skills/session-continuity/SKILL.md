---
name: session-continuity
description: 'Protocol for a mission session (worker, conductor or task session in a terminal) that only waits on someone outside, such as a reviewer, a reply, a deploy or a decision: it tells the bot or conductor that launched it what it waits on, waits 30 minutes with the prompt cache still warm, and if nothing arrives writes its own handoff, files it in the owning bot''s handoff library and says it is safe to close; the bot listens for the event and relaunches a fresh session with brief plus handoff. Use when writing a brief for a conductor or worker under a bot, when a session says it is waiting on a person, when a session went cold or zombie while waiting, or when asked how sessions wait, sleep, hand off or wake. Not for bot Home Chats, listener or routine sessions, or cloud sessions; not for waiting on a machine event with the session staying open (wake-on), a full context (session-handoff-close), a session already idle over 1 hour (session-rescue), tabs dropped by a reboot (wake-sessions) or launching workers (agent-orchestration).'
license: MIT
compatibility: 'Orca sessions that report to a bot or conductor (`orca orchestration`, `orca automations`). Works on macOS, Linux, WSL and Windows; the timer has one route per shell and per harness below. Without a bot, skip the bot side and hand the handoff path to the owner.'
metadata:
  author: UPEX Galaxy
---

# session-continuity

A session that waits on a person costs money either way: kept open, its prompt cache expires after
1 hour and writing to it re-pays the whole context; forgotten, the wait is lost work. So a mission
session never sits idle on a person. It waits 30 minutes (cache still warm), then hands itself off
and lets its bot wake a fresh session when the news lands.

Two roles. The **session** owns its handoff. The **bot** owns listening and relaunching: the owning
bot is the one named in the brief (`~/.agents/BOTS.yml` lists bots and scopes). The bot writes a
handoff only by rescue, for a session that already went cold.

## Scope

- **In:** mission sessions in terminals: workers, conductors, task sessions.
- **Out:** bot Home Chats (mail wakes them), routine and listener sessions (for example a
  customer-facing channel), cloud sessions (`claude --cloud`; see `claude-cloud`).

## Which skill when

| Situation | Skill |
|---|---|
| Waiting on a person or an outside party, nothing else to do | this one |
| Waiting on a PR, CI run or ticket, and the session stays open | `wake-on` |
| Context nearly full, session can still act | the project's `session-handoff`, then `session-handoff-close` |
| Session already idle over 1 hour | `session-rescue` |
| Tabs dropped by a reboot or crash | `wake-sessions` |
| Launching and steering workers | `agent-orchestration` |

The full lifecycle table lives in `session-rescue/references/lifecycle.md`.

## Session side (put this in every brief)

1. **Mission.** Start with one goal and a "done means". When it is met, report and stop; a finished
   session gets closed, not kept.
2. **Gate: does the 30-minute rule apply?** Check in order; the first match decides.

   | Wait | Do |
   |---|---|
   | An owner decision already filed as `Needs you` (a deck, a preview) | report it and close at once, no timer |
   | A job this session started (cloud render, cloud transcription) | keep polling; never hand off mid-job |
   | Expected to end soon (CI already running, under about 15 minutes) | wait it out, no handoff |
   | Context under about 100k and the wait is short | skip the handoff; stay idle and resume |
   | Someone outside (reviewer, reply, deploy, decision not yet filed) with nothing else useful to do | steps 3 to 6 |

3. **Announce.** Tell whoever launched you (the bot or conductor named in the brief) what you wait on
   and where it will show up (PR, Slack channel or DM, person):
   `orca orchestration send --to <launcher> --type question --subject "Waiting" --body "<what, where>"`.
4. **Timer.** Arm 30 minutes so its exit wakes you before the cache expires. Pick by harness:

   | Harness and shell | Command |
   |---|---|
   | Claude Code, macOS, Linux, WSL | `sleep 1800` as a background command (`run_in_background`) |
   | Claude Code, Windows PowerShell | `Start-Sleep -Seconds 1800` as a background command |
   | Codex, OpenCode or any harness with no background commands | ask the bot to arm the timer, or create `orca automations create --once --by <ISO time 30 min ahead> ...` yourself when the brief allows it, or hand off right away (step 6) |
5. **Woken by news** (the launcher's mail arrives first): carry on with the mission. A later timer
   exit is harmless.
6. **Woken by the timer with no news:** write the handoff with the project's `session-handoff` skill,
   or by hand when the project has none. It records goal, state, what you wait on, next step, files,
   the head SHA and PR state. Launch no successor. Copy it to
   `<handoff-library>/<project>/<YYYY-MM-DD>-<session-name>-NN.md`; the brief names the library, by
   default `~/.orca/bots/<bot>/handoffs/<project>/`. Before "safe to close":
   - Leave no uncommitted or unpushed work: push the branch, or list it under `PERISHABLE`. That
     section may also hold external storage paths and signed URLs, each with its expiry.
   - In a shared checkout (no worktrees), also switch the checkout back to its base branch.
   - A PR you opened stays watched: the bot's wait (below) carries the watch until relaunch.

   Then report. A session started with `orca orchestration worker-start` ends with `worker_done`
   (`--outcome` succeeded, body: blocked on X, handoff path, safe to close). Any other session sends
   its launcher one line with the same facts. A mission still running is no exception: a half-done
   mission that waits still hands off at 30 minutes.

## Bot side

1. **Listen.** One Orca wait per handoff, linked to the bot item with `--item <n>`, wakes the bot at
   zero tokens. A PR wait uses the PR watcher; anything else uses one `--once` automation:

   ```
   orca automations watch-pr <owner/repo#n> --bot <name> --for 2h --prompt "<session-name> waits on this PR. Relaunch it from <handoff path>."
   orca automations create --name "wake <session-name>" --bot <name> --once --by <ISO deadline> --item <n> \
     --on "<source>.<event> subject=<PR or thread link> from=@<person>" \
     --prompt "<session-name> waits on <X>. Relaunch it from <handoff path> with its brief and this news, or say the deadline came."
   ```

   `orca automations trigger-options` lists the events; `--by` caps the wait (the default without it
   is 7 days). A bot with no connector for the event keeps a local precheck script as the fallback;
   that script stays in the bot's own home, not here.
2. **Link.** Attach the handoff file to the same item, so the item shows what the wait is for.
3. **Close.** After "safe to close":
   - Orca session: `orca terminal close --terminal <handle> --tab` (`session-handoff-close` has the checks).
   - JITSO project (`jitso/jitso.yaml` present, `jitso` on PATH): `jitso close <launch id>`, never
     `orca terminal close`.

   Chat tabs belong to the owner.
4. **Wake.** When the event lands, relaunch a fresh session in the same workspace with the original
   brief, the handoff path to read first, and the news.
   - Plain Orca: `orca orchestration worker-start` with the brief and the handoff path.
   - JITSO project: `jitso launch` only (`jitso` skill), with brief plus handoff path.
   - Harness, model and account follow the tier table in `~/.agents/DISPATCH-PREFERENCES.md`,
     temporary override included; no fixed account.
   - Resume the old session only if its context was under about 100k and its cache is warm.
   - The `--once` automation deletes itself on firing; a `watch-pr` wait ends with the PR.
5. **Rescue.** A session already cold (idle over 1 hour) is never written to: use `session-rescue`,
   file the result in the library, relaunch from it, then close the old tab.
6. **Brief rule.** Every brief the bot sends includes the session-side block above, with the library
   path and the launcher filled in.

## Library

One Markdown file per handoff under `<handoff-library>/<project>/`, newest number last. A relaunch
reads the newest file for that session name. Delete a handoff once its successor finished the mission.

## With nobody at the keyboard

The protocol already runs unattended. When the launcher is unreachable, `orca orchestration send`
fails: write the handoff anyway, say in the final message where it is and that nobody answered, and
stop. Never replace the launcher's question with a local prompt to the owner.
