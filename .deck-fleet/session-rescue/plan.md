# Plan: session-rescue deck

Source: skills/session-rescue/ (SKILL.md, references/brief-template.md, references/lifecycle.md, scripts/export-transcript.py). New deck, no production text to carry.
`disable-model-invocation` is not set, so the Implicit state is enabled.

## Phases (4, pilot map)
| # | Phase | Tools | Carried object |
|---|---|---|---|
| 1 | Decide | chat (owner asks), term (`orca agent show`, status line) | session id `c0ffee11` (fictional) |
| 2 | Export | term (`export-transcript.py`) | `transcript.txt` |
| 3 | Packet | edit (`rescue.md`, ten-section brief) | `rescue.md` |
| 4 | Launch and close | term (`orca agent launch`, `agent read`), chat (successor answer), term (`terminal close`) | `successor` |

## Cover prompts (§2.1)
- Explicit: `/session-rescue <session>` (Claude Code, OpenCode), `$session-rescue` Codex, `/skill:session-rescue` Pi.
- Implicit: "My Orca tab has been idle for hours and its cache expired; continue it without writing to it". Caller: wake-sessions (sends cold tabs here).

## Entry routes and next skills
Entry: owner request; `wake-sessions` (cold tab in the survey). Neighbors: `cache-heartbeat` (prevents), `session-handoff-close` (closes old tab), `wake-on`, `session-continuity`, project `session-handoff`.

## Coverage (source topic -> phase -> Detail topic)
| Source | Phase | Detail topic |
|---|---|---|
| Why cold cache costs (307k) | 1 | Cold cache |
| UI vs CLI table | 1 | UI vs CLI |
| When to rescue table | 1 | When to rescue |
| Setup values | 1 | Setup values |
| Two modes (excerpt/full) | 2 | Two modes |
| Procedure 1-3 (identify, find id, export), redaction | 2 | Export and redaction |
| Procedure 4 packet order, brief ten sections | 3 | Packet order, Ten sections |
| Procedure 5-6 launch, confirm, rescue prompt, dry run | 4 | Launch and confirm |
| Procedure 7 close | 4 | Close the old session |
| Measured limits, unattended | 4 | Measured limits |
| lifecycle.md table | 4 | Lifecycle |
