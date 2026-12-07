---
name: cache-heartbeat
description: Keep the prompt cache of idle Claude Code sessions warm with a cheap ping, so the first message after a long pause reads the cache instead of rewriting the whole context. Use when the user leaves sessions open for hours, asks why the first message after a break eats their plan limits, wants to install, pilot, pause, measure or remove the cache keepalive, or asks to add or drop a session from it. Spanish triggers include "latido de la caché", "mantener viva la caché", "la caché venció", "sesión que espera", "keep-alive de la caché", "apagá el latido". Claude Code only, local terminal sessions only.
license: MIT
compatibility: Claude Code v2.1.290 or later (asyncRewake hooks, idle compaction), bash and jq. macOS or Linux.
metadata:
  author: UPEX Galaxy
---

# cache-heartbeat

On a Claude subscription, the main conversation's prompt cache lives one hour after the last request started. When it
expires, the next message rewrites the whole context to the cache at the write rate (2x for the one-hour cache) instead of
reading it (0.1x). On a 500k-token session that is about a million token-equivalents for one message.

cache-heartbeat sends the idle session a tiny turn ("Cache heartbeat: reply only 'ok'…") about 50 minutes after it stopped. That turn reads
the cache, which restarts its one-hour clock, and costs about a twentieth of one rewrite. After a few pings in a row it stops,
and Claude Code's own idle compaction takes over for long sessions.

The heartbeat only protects a cache that is still warm. A session whose cache already expired (status line `Cache: ❄️ COLD`) gets `session-rescue`, not a ping; the table of which skill when is in [`session-rescue/references/lifecycle.md`](../session-rescue/references/lifecycle.md).

## How it works

Three hooks, all calling `scripts/cache-heartbeat.sh`:

| Hook | Command | What it does |
|---|---|---|
| `Stop`, with `asyncRewake: true` and `timeout: 3600` | `cache-heartbeat.sh stop` | Runs in the background after every turn. Sleeps `CACHE_HEARTBEAT_INTERVAL`, then exits 2, and Claude Code wakes the idle session with the hook's stderr as the ping. |
| `UserPromptSubmit` | `cache-heartbeat.sh prompt` | A real prompt kills the pending ping and resets the counter. The ping itself also arrives here; it is recognized by its text and ignored. |
| `SessionEnd` | `cache-heartbeat.sh end` | Kills the pending ping. |

`asyncRewake` is the delivery path: nothing is typed into the terminal, and a half-typed draft in the input box survives the
ping (tested). Before it pings, the script checks again that nothing happened since its own `Stop`, that the session is
still allowlisted, that the transcript has not moved, and, in an Orca terminal, that the screen shows no menu or dialog
(`orca terminal read --screen`). With a menu open it re-checks once a minute, three times, then skips that ping.

It never pings:

- a session outside the allowlist (the pilot is opt-in);
- an Orca worker or bot chat (`ORCA_STRUCTURED_SESSION=1`, a `structworker_` handle, or a folder under `~/.orca/bots/`): bot chats relaunch on every message anyway;
- a cloud session (`CLAUDE_CODE_REMOTE=true`);
- a session whose context is above `CACHE_HEARTBEAT_MAX_TOKENS` (700k by default): it needs a handoff, not a ping;
- after `CACHE_HEARTBEAT_MAX` pings in a row (8 by default, about 7 hours).

## State and settings

Everything lives under `CACHE_HEARTBEAT_HOME`, by default `<CLAUDE_CONFIG_DIR or ~/.claude>/cache-heartbeat/`, so each Claude profile (for
example `~/.claude-curacity`) has its own allowlist, switch and logs. The skill was first called `latido`: on the first run
under the new name the script copies the old `<profile>/latido/` folder (allowlist, switch, config, session logs) into the new
one and renames the logs, so a running pilot carries on. The old folder is left for you to delete. `install` also replaces
any hook that still points at the old `latido.sh` in the same write, with no gap and no duplicates.

| File | Meaning |
|---|---|
| `allowlist` | one entry per line: a session id, or `dir:/absolute/path` for every session under that folder |
| `off` | present = no session pings |
| `config` | optional shell lines overriding the variables below |
| `sessions/<id>/cache-heartbeat.log` | one line per event: `turn`, `scheduled`, `fired`, `pong`, `cancelled`, `skip`, `cap`, `killed` (the pending ping was killed from outside), `end`, with token counts |

| Variable | Default | Meaning |
|---|---|---|
| `CACHE_HEARTBEAT_INTERVAL` | `3000` | seconds after `Stop` before the ping; clamped so the ping lands inside the hour |
| `CACHE_HEARTBEAT_MAX` | `8` | pings in a row without a real prompt |
| `CACHE_HEARTBEAT_MAX_TOKENS` | `700000` | context size above which the session is left alone |
| `CACHE_HEARTBEAT_MESSAGE` | an English one-liner | the ping text; keep it short and tool-free |
| `CACHE_HEARTBEAT_MENU_RETRIES` | `3` | one-minute re-checks while a menu is open |

## Commands

Run from the skill folder (`S=~/.agents/skills/cache-heartbeat/scripts/cache-heartbeat.sh`):

```bash
$S install ~/.claude/settings.json            # dry run: prints the hooks section it would write
$S install ~/.claude/settings.json --apply    # writes it, with a timestamped backup next to the file
$S uninstall ~/.claude/settings.json --apply  # removes only this skill's hooks
$S allow <session-id>                         # or: allow dir:/Users/me/projects/app
$S deny <session-id>
$S list                                       # allowlist and settings in effect
$S off | on                                   # global switch for this profile
$S report [session-id]                        # pings, their token cost, and one rewrite for comparison
```

For a second profile, run the same commands with `CLAUDE_CONFIG_DIR=~/.claude-curacity` set, and install into that
profile's `settings.json`.

## Rules for the agent

- Never install the hooks into a settings file without the user's explicit yes for that file. Show the dry run first.
- Pilot first: two or three real sessions in the allowlist, then compare with `/usage` (the `Prompt cache (main)` line: misses
  and `warm`) and `cache-heartbeat.sh report`. A session id is in the Claude Code footer or in `/status`.
- Claude Code's settings watcher picks up hook edits in sessions already open, so no restart is needed; confirm with the
  first `turn` line in that session's log. The allowlist and the `off` switch apply at once.
- A pending ping dies with its session: quitting Claude Code or rebooting the machine drops it, and while the machine
  sleeps the timer pauses. That is fine (no session, no cache to keep), but a pilot needs the machine awake.
- If a ping ever runs tools or writes more than a line, shorten `CACHE_HEARTBEAT_MESSAGE` or turn cache-heartbeat off and report it.

## With idle compaction and auto-compact

Idle compaction (on by default; `idleCompaction` in settings) compacts a session of 200k tokens or more after about 54
idle minutes. A ping at 50 minutes restarts that clock, so while the heartbeat runs, idle compaction does not, until the
cap (8 pings) hands over to it. So the two are alternatives, not layers:

- **Heartbeat**: keeps the full context for pauses of one to a few hours, at about 0.1x of the context per ping.
- **Idle compaction**: one summary instead of up to 8 pings, at the cost of the detail a summary drops.
- Sessions under 200k are not touched by idle compaction; only the heartbeat protects them.

`autoCompactWindow` (400k in the Yuki and Curi bot homes) compacts before a session grows past that size, so those sessions
stay under `CACHE_HEARTBEAT_MAX_TOKENS`. The 700k default is a safety net, not a tuning knob; never set it below the compact
window, or the sessions that sit just under a compaction stop being protected. Bot chats are excluded anyway.

## Measure

`/usage` in the session shows `Prompt cache (main)`: requests, share from cache, misses, and whether the cache is warm. A
working pilot shows pings in the log, `pong` lines with `cache_write` near zero, and no miss on the first real message after
a long pause. `cache-heartbeat.sh report` adds the pings' token cost next to one rewrite of the same context.

Plan limits: Anthropic does not publish how tokens weigh against plan limits. Community measurements put a cache read at
about 0 to 0.1 of an input token and a cache write at about one input token or more, so a ping is cheap and a rewrite is not.
Sources and the reasoning: `references/sources.md`.
