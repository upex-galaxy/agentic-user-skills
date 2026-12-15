# Session lifecycle: which skill when

The one table for how an Orca session moves between states. The other skills link here instead of repeating it.

| Situation | Signal | Do | Skill |
|---|---|---|---|
| Warm and idle, will be used within the hour | last turn under 1 h; status line has no `Cache: COLD` | write to it directly | none |
| Warm and idle, will be used in a few hours | the pause is longer than the cache | arm the keepalive ping so the cache stays warm | `cache-heartbeat` |
| Waiting on a person (reviewer, reply, decision) with nothing else to do | an outside party, not an event the session can watch | tell the bot, wait 30 min, then hand off and let the bot relaunch on the news | `session-continuity` |
| Waiting for a PR, CI run, ticket or file | an event, not a person | watch it at zero tokens; the session wakes on the event | `wake-on` |
| Cold (idle over 1 h), context over ~100k, pending work | status line `Cache: ❄️ COLD`, or the `Cache` column of the survey says `cold` | rescue: build the packet from outside and launch a successor; owner's OK each time | `session-rescue` |
| Cold, context under ~100k | same | the owner chooses a cheap restart or a direct write; no rescue | `session-rescue` (table "When to rescue") |
| Tabs dropped by a reboot, crash or stuck menu | tab at a shell, asleep, or on a picker | survey, gate on the cache, resume the warm ones one canary first | `wake-sessions` |
| Context nearly full (~500k and up) in a session that can still act | status line context | `/session-handoff` (the project's own, when it has one), then close the old tab | `session-handoff-close` |
| Blocked on a usage limit | `blocked (usage-limit)` | not alive: hand off from its transcript, then close | `session-rescue`, `session-handoff-close` |

Project-level `session-handoff` skills (for example in a product repo or a boilerplate) own the handoff file and its template; they are not part of this repo and are referenced, not edited, from here.
