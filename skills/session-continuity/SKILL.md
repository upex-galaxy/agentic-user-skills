---
name: session-continuity
description: 'Protocol for a session that only waits on someone outside (a reviewer, a reply, a deploy, a decision): it tells its bot what it waits on, waits 30 minutes with the prompt cache still warm, and if nothing arrives writes its own handoff, files it in the bot''s handoff library and says it is safe to close; the bot listens for the event and relaunches a fresh session with brief plus handoff. Use when writing a brief for a conductor or worker under a bot, when a session says it is waiting on a person, when a session went cold or zombie while waiting, or when asked how sessions wait, sleep, hand off or wake. Not for waiting on a machine event with the session staying open (wake-on), a full context (session-handoff-close), a session already idle over 1 hour (session-rescue), tabs dropped by a reboot (wake-sessions) or launching workers (agent-orchestration).'
license: MIT
compatibility: 'Orca sessions that report to a bot (`orca orchestration`, `orca automations`). The 30-minute timer runs on macOS, Linux, WSL and Windows; each shell has its own command below. Without a bot, skip the bot side and hand the handoff path to the owner.'
metadata:
  author: UPEX Galaxy
---

# session-continuity

A session that waits on a person costs money either way: kept open, its prompt cache expires after
1 hour and writing to it re-pays the whole context; forgotten, the wait is lost work. So a session
never sits idle on a person. It waits 30 minutes (cache still warm), then hands itself off and lets
its bot wake a fresh session when the news lands.

Two roles. The **session** (conductor or worker) owns its handoff. The **bot** (`bot:<name>`, the
session's parent) owns listening and relaunching. The bot writes a handoff only by rescue, for a
session that already went cold.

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

1. **Mission.** Start with one goal and a "done means". When it is met, report to the bot and stop;
   a finished session gets closed, not kept.
2. **Blocked on someone outside** (reviewer, Slack reply, deploy, the owner's decision) with nothing
   else useful to do:
   - Tell the bot what you wait on and where it will show up (PR number, Slack channel or DM, person):
     `orca orchestration send --to bot:<name> --type question --subject "Waiting" --body "<what, where>"`.
   - Arm the 30-minute timer as a background command, so its exit wakes you before the cache expires:

     | Shell | Command |
     |---|---|
     | macOS, Linux, WSL | `sleep 1800` |
     | Windows PowerShell | `Start-Sleep -Seconds 1800` |
     | Any OS with Node or Bun | `node -e "setTimeout(()=>{},1800000)"` |

     Claude Code runs it with `run_in_background`; other harnesses use their own background-command
     feature. A harness with no background commands skips the timer: write the handoff right away.
3. **Woken by news** (the bot's mail arrives first): carry on with the mission. The timer exit is harmless.
4. **Woken by the timer with no news:** write the handoff with the project's `session-handoff`
   skill, or by hand when the project has none (goal, state, what you wait on, next step, files).
   Launch no successor. Copy it to `<handoff-library>/<project>/<YYYY-MM-DD>-<session-name>-NN.md`
   (the library path comes from the bot's brief). Then send the bot one line: what you wait on, the
   handoff path, "safe to close". Leave no uncommitted or unpushed work: push to a branch, or list
   it in the handoff as PERISHABLE.
5. **A mission still running is no exception.** A half-done mission that is waiting still hands off
   at 30 minutes.

## Bot side

1. **Listen.** Register the wait with one automation per handoff, so an event or a deadline wakes
   the bot at zero tokens while it sleeps:

   ```
   orca automations create --name "wake <session-name>" --bot <name> --once --by <ISO deadline> \
     --on "<source>.<event> subject=<PR or thread link> from=@<person>" \
     --prompt "<session-name> waits on <X>. Relaunch it from <handoff path> with its brief and this news, or say the deadline came."
   ```

   `orca automations trigger-options` lists the events; `--by` is the longest the bot lets the wait
   last (the CLI default without it is 7 days). Link the wait to its item with `--item <n>`.
2. **Close.** After "safe to close", close the tab: `orca terminal close --terminal <handle> --tab`
   (`session-handoff-close` has the checks). Chat tabs belong to the owner.
3. **Wake.** When the event lands, launch a fresh session in the same workspace with the original
   brief, the handoff path to read first, and the news. Resume the old session only if its context
   was under about 100k and its cache is warm. The `--once` automation deletes itself on firing.
4. **Rescue.** A session already cold (idle over 1 hour) is never written to: use `session-rescue`,
   file the result in the library, relaunch from it, then close the old tab.
5. **Brief rule.** Every brief the bot sends includes the session-side block above, with the
   library path filled in.

## Library

One Markdown file per handoff under `<handoff-library>/<project>/`, newest number last. A relaunch
reads the newest file for that session name. Delete a handoff once its successor finished the mission.

## With nobody at the keyboard

The protocol already runs unattended. When the bot is unreachable, `orca orchestration send` fails:
write the handoff anyway, say in the final message where it is and that the bot did not answer, and
stop. Never replace the bot's question with a local prompt to the owner.
