# Plan: show-me-your-work deck (rebuild)

Skill: a decision trail for long or unattended work (one TSV, one row per decision). No `disable-model-invocation`, so Implicit is enabled. Verified caller: `agent-orchestration` ("Brakes and the decision log").

## Cover (section 2.1)
- Explicit: `/show-me-your-work migrate-widgets` (Claude Code, OpenCode), `$show-me-your-work migrate-widgets` (Codex), `/skill:show-me-your-work migrate-widgets` (Pi).
- Implicit: "migrate the 100 components tonight, unattended, and leave me the decision trail so I can review it tomorrow"; the line under it names `/agent-orchestration`.

## Phases
| # | Phase | Tools | Carried object | Slides |
|---|---|---|---|---|
| 1 | Prepare | Chat, Terminal | `decisions.tsv` | task, create the log, `start` row |
| 2 | Record | Terminal, VS Code | a row | what earns a row, six columns, `log.sh` |
| 3 | Audit | Terminal, VS Code | a new row | re-check against the work, correct by appending |
| 4 | Deliver | Chat, Terminal | the trail | cross-model review, read and commit decision, related skills |

Entry routes: a person asks for long or unattended work (directly or implicitly); another skill (`/agent-orchestration`) routes its worker log here. Next skills: `humanizer` (row text), `agent-orchestration`.

## Coverage (production topic → phase → Detail topic)
| Production | Phase | Detail topic |
|---|---|---|
| Portada (invocation, install) | 1 | Portada |
| Se activa con, Dónde vive, Cuándo hacer commit | 1 | Dónde vive y cuándo se activa |
| Fila start | 1 | Fila start |
| Qué se registra, Qué se omite | 2 | Qué se registra |
| El formato (six columns) | 2 | El formato |
| Ejemplo (two rows) | 2 | Ejemplo |
| Registrar (`log.sh`) | 2 | Registrar con log.sh |
| Append-only | 3 | Append-only |
| Auditoría contra la transcripción | 3 | Auditoría contra la transcripción |
| Revisión cruzada | 4 | Revisión cruzada |
| Cierre (cómo se lee, relacionadas, deck path) | 4 | Cierre |

Frames reused from the pilot: `chat`, `term`, `edit` (no new frames). `term` arrow regex extended for `git|cp|column|sed`.
