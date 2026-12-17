# Plan: claude-cloud deck (rebuild on the presentation standard)

Frame: pilot `test-automation` player, copied; CSS identical. ES uses tuteo and no opening ¿ ¡ (repo README).

## Cover
- `/claude-cloud`, harness logos Claude Code `/claude-cloud …`, Codex `$claude-cloud …`, OpenCode `/claude-cloud …`, Pi `/skill:claude-cloud …`.
- Explicit prompt: `/claude-cloud launch DEMO-42 in the cloud` (ES: `lanza DEMO-42 en la nube`), fictional arguments, keyed by host name.
- Implicit (SKILL.md has no `disable-model-invocation`, so enabled): "Run DEMO-42 in a cloud session and tell me when its branch is pushed". Caller named: `/agent-orchestration` (its routing table sends units that need no local secrets to `claude-cloud`).

## Entry routes (slide 2)
Direct request from a person; by assignment from `/agent-orchestration` (verified in its SKILL.md line 35) and `/explain` (render-remote.md, parallel renders).

## Folder (slide 3)
claude-cloud/ → SKILL.md → references/ → scripts/ (file list dialog) → templates/ (runbook.md).

## Phases (4), carried objects
| # | Phase | Tools | Carried objects |
|---|---|---|---|
| 0 | Decidir / Decide | chat (task vs fleet vs local), terminal (`task.sh --check`), chat (when not) | DEMO-42, branch |
| 1 | Preparar / Prepare | terminal (profile check), cloud settings (environment fields), editor (settings.json, hook, setup script), terminal (first-run test) | profile, env_demo, hook |
| 2 | Lanzar / Launch | editor (runbook.md), terminal (worktree up, launch pilot, queue), cloud sessions list (running, stuck, waiting), chat in claude.ai (wake) | runbook.md, pilot-unit, session URL |
| 3 | Cosechar / Harvest | terminal (watch.sh, delivery marker), GitHub (unit branch), terminal (close: worktree down, branch delete asks first), chat (next skills) | delivery.json, fleet/unit-01 |

New frame: `cloud` (claude.ai/code list of sessions or environment fields), built from existing CSS (rows, chips).

## Coverage: production topic → phase → Detail topic
| Production slide | Phase | Detail topic |
|---|---|---|
| Portada | 0 | 1 Portada |
| Cuándo se usa | 0 | 2 Cuándo se usa |
| Preparación | 1 | 3 Preparación |
| (new, from SKILL.md §3) | 1 | 4 Entorno · campos |
| (new, from verify-and-diagnose.md) | 1 | 5 Primera prueba |
| El método | 2 | 6 El método |
| Despertar una sesión | 2 | 7 Despertar una sesión |
| Trampas | 3 | 8 Trampas |
| Dónde queda todo | 3 | 9 Dónde queda todo |

Production notes lines ("Fuente: …") are kept in each topic. Checkpoints: 3 questions per phase.
