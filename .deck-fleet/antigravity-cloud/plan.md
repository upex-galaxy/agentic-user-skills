# Plan: antigravity-cloud deck (new, no production deck)

Base: test-automation pilot (read-only exit + gate shape). Generated from one Python data file for ES and EN.

## Cover
- Explicit: Claude Code `/antigravity-cloud review acme/shop`, Codex `$antigravity-cloud review acme/shop`, OpenCode `/antigravity-cloud ...`, Pi `/skill:antigravity-cloud ...` (keyed by host).
- Implicit: plain sentence matching the description ("Antigravity Remote"). Caller named: `/agent-cloud`. SKILL.md has no `disable-model-invocation`, so Implicit stays enabled.

## Entry routes
Person (direct) and `/agent-cloud` (router, verified in its SKILL.md). Next skills: `claude-cloud`, `codex-cloud`, `agent-cloud`, `playwright-profiles`.

## Phases (4) and carried objects
| # | Phase | Tools | Cargo |
|---|---|---|---|
| 1 | Preparar (cuenta y cuota) | Chat, Antigravity web, Terminal | acme/shop, cuota Neon |
| 2 | Crear (proyecto y entorno) | Antigravity web (project, levels), setup editor, variables | acme/shop |
| 3 | Ejecutar (tarea interactiva) | Terminal (no `--print`), web composer, timings | acme/shop, prompt |
| 4 | Leer (resultado y cuota) | Antigravity Review tab, Terminal (clean clone, usage), Chat report | acme/shop, informe |

## Slides (24)
cover, invocation, files (4 tree rows), then per phase: map, 2-4 tool scenes, checkpoint (3 questions).

## Coverage (SKILL.md section -> phase -> Detail topic)
| Source | Phase | Topic |
|---|---|---|
| No unattended launch banner | 1, 3 | 1 Requisitos, 6 Lanzar y modos |
| Required setup 1-3 | 1 | 1 Requisitos |
| 1 Quota first + table | 1 | 2 Cuota primero |
| 2 Create the project + levels table | 2 | 3 Crear el proyecto |
| 3 Setup script | 2 | 4 Script de configuracion |
| 4 Variables | 2 | 5 Variables |
| 5 Run and read, step 1 | 3 | 6 Lanzar y modos |
| 5 step 2 (wall clock) | 3 | 7 Tiempos medidos |
| 5 steps 3-4 | 4 | 8 Leer el resultado |
| Traps | 4 | 9 Trampas medidas |
