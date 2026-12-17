# Plan: agent-orchestration deck

Base: approved pilot player (via the approved `wake-on` deck of this repo). Both files rebuilt on it; data, cover, tree, frames, quizzes and Detail topics are new. ES uses tuteo.

## Phases (4)
| # | Phase | Tools touched | Carried object | Output |
|---|---|---|---|---|
| 1 | Decidir | Claude Code chat, Terminal | `demo-7` | orchestration or subagent; runtime gate; launch mode; fallback `launch.txt` |
| 2 | Preparar | VS Code (`run.md`, `W-brief`), Terminal | `run.md`, `W-demo-7-login` | topology, claims, scope dir, briefs, worktree on the remote base |
| 3 | Lanzar y esperar | Terminal, Claude Code | `task_demo7a`, `ask` | worker started, named, ready; turn ended; mail answered |
| 4 | Cerrar | Terminal, Claude Code | `worker_done` | integration verified, release, audit, report in counts, sibling skills |

## Cover (§2.1)
`disable-model-invocation` is not set: Implicit enabled. Explicit: `/agent-orchestration` (Codex `$`, Pi `/skill:`). Implicit sentence matches the description ("parallelize work across sessions"); verified pointer: `/claude-cloud` sends fleets that need supervision to it.

## Entry routes / next skills
Entry: a person asks directly; implicit: `/claude-cloud` points a supervised fleet here, a brief names it. Next: `session-handoff-close`, `wake-sessions`, `session-continuity`, `claude-cloud`, `show-me-your-work`.

## Coverage (production topic -> phase -> Detail topic)
| Production slide | Phase | Detail topic |
|---|---|---|
| 1 Cover | 1 | Portada |
| 2 Cuándo se activa | 1 | Cuándo se activa |
| 3 Dos gates | 1 | Dos gates |
| 4 Ciclo del conductor | 2 | El ciclo del conductor |
| 5 Reglas | 3 | Reglas |
| 6 Cierre | 4 | Cierre |
