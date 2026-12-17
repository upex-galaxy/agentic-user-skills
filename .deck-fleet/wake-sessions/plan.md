# Plan: wake-sessions deck

Skill: `wake-sessions` (Orca tabs of Claude Code sessions, dry run first). No `disable-model-invocation`, so Implicit is enabled.
Base: test-automation pilot player. New screen frame `orca` (tab list with state chips); reuses `term`, `chat`.

## Phases (4, 28 slides)
| # | Phase | Tools | Carried objects | Slides |
|---|---|---|---|---|
| 0 | Relevar / Survey | Terminal, Orca | `survey.py`, tabs + states, session 7f3a | map, survey, states, evidence, checks, quiz |
| 1 | Decidir / Decide | Orca, Terminal, Chat | term_a1, dry run | map, cache gate, close candidates, close commands, dry run and go, quiz |
| 2 | Reanudar / Resume | Terminal, Orca | term_b2, docs-pass | map, canary, read the screen, verify, asleep tabs, quiz |
| 3 | Cerrar / Close | Chat, Terminal, Orca | status request, wake-on watch, reply map | map, ask state, follow-up, final map, close, combinations, quiz |

## Cover
Explicit: `/wake-sessions wake the demo-app workspace` (Codex `$`, Pi `/skill:`). Implicit sentence matches the description ("my Mac rebooted, wake the sessions..."); via-line names session-continuity and session-rescue as skills that point here.

## Entry routes / next skills
Direct request after a reboot or pause; session-continuity and session-rescue point here; nobody at the keyboard = dry run only. Next: session-rescue (cold tabs), session-handoff-close (superseded), wake-on (follow-up watch), claude-cloud (cloud sessions), orca-cli, orchestration, cli-accounts, agent-orchestration.

## Coverage (production topic -> phase -> Detail topic)
| Production topic | Phase | Detail |
|---|---|---|
| Cover / purpose / install | 0 | Portada |
| Cuando: shell, dormidas, trabadas | 0 | Estados de pestaña |
| Dry run: relevar, mapear, chequear, contexto | 0 | Dry run (texto original) |
| Reanudar: releer, reanudar, verificar, dialogos | 2 | Reanudar (texto original) |
| Cierre: pedir estado, seguimiento, mapa final | 3 | Cierre (texto original) |
| Reglas: sin permiso, con duda, fuera de v1, compone | 3 | Reglas (texto original) |
| SKILL.md only (added): mapping evidence, checks, cache gate, close candidates, canary table, ghost entries, status request, hard rules, composes, cloud, nobody at the keyboard | 0-3 | topics 4-17 |
