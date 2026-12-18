# Plan: cache-heartbeat deck (new deck, second wave)

Base: the approved `wake-on` deck of this repo (already adapted to tuteo, neutral `Chat`, lessons 1-39), swapped to this skill's data. No `disable-model-invocation` in SKILL.md, so Implicit stays enabled.

## Phases (4)

| # | Phase | Tools touched | Carried object | What the agent decides |
|---|---|---|---|---|
| 1 | Preparar | Terminal (`install` dry run, `install --apply`, `allow`, `list`), VS Code (settings.json hooks) | `settings.json`, allowlist entry | Shows the dry run first; writes only with a yes for that file; pilot of 2-3 sessions |
| 2 | Esperar | Claude Code session (Stop hook running, cache clock), Terminal (log `turn`, `scheduled`) | `Stop hook` | Who never gets a ping (off, cloud, Orca worker, not allowlisted, context over 700k, cap) |
| 3 | Latir | Claude Code session (ping arrives, `ok`), Terminal (log `fired`, `pong`, `cancelled`, `cap`) | `ping 1 of 8` | Re-checks before pinging (token, allowlist, transcript, menu); real prompt cancels; cap hands over to idle compaction |
| 4 | Medir y cerrar | Terminal (`report`, `off`/`on`, `deny`, `uninstall --apply`), Chat (companion skills) | `report` | Reads misses and warm in `/usage`; turns it off or removes it; picks the companion skill |

## Cover
- Explicit: Claude Code `/cache-heartbeat mantén viva la caché de esta sesión`, Codex `$cache-heartbeat ...`, OpenCode `/cache-heartbeat ...`, Pi `/skill:cache-heartbeat ...`. Implicit sentence: "Mantén viva la caché de esta sesión mientras se queda horas quieta". Highlighted token: `esta sesión`.
- SKILL.md has no `disable-model-invocation`: Implicit enabled. Verified implicit caller: `/wake-sessions` (a resumed session that will idle for hours arms `cache-heartbeat`).
- Note: the skill itself works on Claude Code only (hooks); the cover keeps the four hosts of the standard and the Detail topic "Dónde corre" says the heartbeat protects Claude Code sessions only.

## Entry routes
Direct request (install, pilot, pause, measure, remove, add or drop a session). Implicit: `/wake-sessions` (resumed session idle for hours), `/wake-on` (long wait, pair with the heartbeat), `session-rescue`'s lifecycle table (warm idle for hours → `cache-heartbeat`; cold → `session-rescue`). Upstream artifact, not a caller: the `Cache: COLD` status line.

## Next skills
`session-rescue` (cache already cold), `wake-on` (wait for an event at zero tokens), `wake-sessions` (tabs dropped by a reboot), idle compaction (Claude Code built-in, alternative not layer).

## Coverage (source → phase → Detail topic)

| Source | Phase | Detail topic |
|---|---|---|
| SKILL.md intro (cache lives 1 h, 2x vs 0.1x, 500k example, ~50 min ping) | 1 | Por qué importa la caché |
| How it works: three hooks + asyncRewake + checks before ping | 2 | Los tres hooks |
| Never pings list | 2 | Cuándo nunca late |
| State and settings: folders, allowlist, off, config, logs, `latido` migration | 1 | Estado y archivos |
| Variables table | 2 | Variables |
| Commands | 1 | Comandos |
| Rules for the agent (yes per file, pilot first, watcher, pending ping dies with session, long ping) | 1 | Reglas para el agente |
| With idle compaction and auto-compact | 3 | Con compactación en reposo |
| Measure (`/usage`, report, plan limits) | 4 | Medir |
| sources.md (cache lifetime, hooks, other harnesses, keepalive and limits, numbers) | 4 | Fuentes y números |
| lifecycle.md (which skill when) | 4 | Con otras skills |
| Compatibility (Claude Code only, macOS or Linux, bash and jq) | 1 | Dónde corre |

## Build
Generated from one Python data file (ES and EN from the same structure), so slide order, phase IDs, reveals, routes and answers match.
