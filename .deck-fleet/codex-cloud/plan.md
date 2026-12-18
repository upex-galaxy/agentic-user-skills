# Plan: codex-cloud deck (new, no production deck)

Base: the approved antigravity-cloud deck of this repo (same cloud family, same single-file skill), itself built on the test-automation pilot. ES and EN are generated from one Python data file, so slide order, phase IDs, reveal counts and answers match.

## Cover
- Explicit (keyed by host): Claude Code `/codex-cloud review acme/shop`, Codex `$codex-cloud review acme/shop`, OpenCode `/codex-cloud review acme/shop`, Pi `/skill:codex-cloud review acme/shop`.
- Implicit: one plain sentence matching the description ("Codex cloud environment"). Caller named: `/agent-cloud` (verified in its SKILL.md). `disable-model-invocation` is not set, so Implicit stays enabled.

## Entry routes and next skills
Person (direct) and `/agent-cloud` (router). Next/neighbour skills: `claude-cloud` (secrets route), `antigravity-cloud`, `agent-cloud`, `playwright-profiles`.

## Phases (4), tools and carried objects
| # | Phase | Tools | Cargo |
|---|---|---|---|
| 1 | Preparar (cuenta, GitHub, brecha del CLI) | Chat, Codex web, Terminal | acme/shop, prueba CLI |
| 2 | Crear (entorno, publicar, ajustes) | Codex web (create, publish, settings) | - |
| 3 | Variables (tipos, diálogo, ruta de secretos) | Codex web, Chat | variables |
| 4 | Ejecutar y leer (tarea, Changes, verificación, informe) | Codex web, Terminal, Chat | acme/shop, informe |

24 slides: cover, invocation, files (4 rows: folder, SKILL.md, two decks), then per phase map + 2-4 scenes + checkpoint (3 questions).

## Coverage (SKILL.md section -> phase -> Detail topic)
| Source | Phase | Topic |
|---|---|---|
| Intro + Gap callout | 1 | 2 La brecha del CLI |
| Required setup 1-3 | 1 | 1 Requisitos |
| 1 Create the environment | 2 | 3 Crear el entorno |
| 2 Settings table | 2 | 4 Ajustes tras publicar |
| 3 Variables (facts) | 3 | 5 Variables |
| 3 Secrets route | 3 | 6 Ruta de secretos |
| 4 Run a task, read the result | 4 | 7 Ejecutar y leer |
| 5 Quota | 4 | 8 Cuota |
| Traps | 4 | 9 Trampas medidas |
