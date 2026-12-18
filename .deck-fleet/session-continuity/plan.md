# Plan: session-continuity deck

Source: `skills/session-continuity/SKILL.md` (no references, no scripts, no evals; folder = SKILL.md + LICENSE).
Base: test-automation pilot (player, CSS, `screenFor`, `transfer`). Frames used: `chat`, `term`, `edit`.
`disable-model-invocation` is not set, so Explicit and Implicit are both enabled.

## Cover prompts (§2.1)
- Explicit: `/session-continuity` + fictional arg `PR #205` (Claude Code, OpenCode `/`, Codex `$`, Pi `/skill:`).
- Implicit: "This session only waits for a person to review PR #205" (matches the description). Caller named: the owning bot, which puts the session-side block in every brief it writes.

## Entry routes (slide 2)
1. Direct: a session says it waits on a person, or someone asks how sessions wait and hand off.
2. By brief: the bot or conductor includes the session-side block in the brief of every mission session.
Next skills: `wake-on`, `session-handoff-close`, `session-rescue`, `wake-sessions`, `agent-orchestration`.

## Phases (4) and carried objects
| # | Phase | Tools | Cargo |
|---|---|---|---|
| 1 | Decide | Chat, Terminal | Mission, Gate |
| 2 | Wait | Chat (bot), Terminal (timer) | Wait, 30 min |
| 3 | Hand off | VS Code (handoff file), Terminal (library), Chat (worker_done) | Handoff, Safe to close |
| 4 | Wake | Terminal (bot waits, close), Chat (relaunch), Terminal (rescue, nobody), Chat (other skills) | Wait, Relaunch |

Checkpoint (3 questions) after each phase. Slides: 24 (3 opening, 4 maps, 12 tool scenes, 4 checkpoints... counted in build).

## Coverage (SKILL.md section -> phase -> Detail topic)
| Section | Phase | Topic |
|---|---|---|
| intro, two roles | 1 | Roles y alcance |
| Scope | 1 | Roles y alcance |
| Which skill when | 4 | Qué skill cuándo |
| Session side 1 Mission | 1 | Misión |
| Session side 2 Gate | 1 | Compuerta de 30 minutos |
| Session side 3 Announce | 2 | Aviso al lanzador |
| Session side 4 Timer | 2 | Temporizador |
| Session side 5-6 Woken | 2 | Despertar |
| Session side 6 handoff, checks, report | 3 | Handoff, Antes de cerrar, Informe |
| Bot 1-2 Listen, Link | 4 | Escucha del bot |
| Bot 3 Close | 4 | Cierre |
| Bot 4 Wake | 4 | Relanzamiento |
| Bot 5 Rescue, 6 Brief rule | 4 | Rescate y brief |
| Library | 3 | Biblioteca |
| Nobody at the keyboard | 4 | Sin nadie al teclado |
