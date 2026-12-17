# Plan: grilling deck

Source: `skills/grilling/SKILL.md` (46 lines, no references, no scripts). No `disable-model-invocation`, so the cover's Implicit state is enabled. Callers verified in the repo: `grill-me` (manual, calls grilling), `grill-with-docs` (manual, calls grilling and domain-modeling), `recursive-self-improvement` (gate 1 uses its question style when installed).

## Phases (4) and tools

| # | Phase | Meaning | Tools touched |
|---|---|---|---|
| 1 | Mapear | plan becomes a design tree; frontier computed | Chat (chat, tree) |
| 2 | Preguntar | one numbered round with recommendations; facts via sub-agent | Chat, Terminal |
| 3 | Resolver | answers reshape the tree; next round; frontier empties | Chat (chat, tree) |
| 4 | Cerrar | shared understanding, confirmation, unattended mode, combos | Chat, VS Code (run notes) |

Carried objects: plan, `Ronda 1`, `Hecho Q1`, `Respuestas`, `Frontera`, `Acuerdo`, `Supuestos`, `Resultado`. New frame: `tree` (decision tree inside the Chat window; same app name, so no hop inside the chat).

## Slides (20)
0 cover, 1 invocation (direct, other skills), 2 folder (SKILL.md, LICENSE, how-it-works, agents/, openai.yaml), then per phase: map, work slides, checkpoint (3 questions each).

## Cover prompts (§2.1)
Explicit: `/grilling pasar el job nocturno a una cola` (Codex `$grilling`, Pi `/skill:grilling`), keyed by host name. Implicit: a plain sentence matching the description; via-line names `/grill-me` and `/grill-with-docs` as callers.

## Entry routes and next skills
Entry: person (direct or phrase), other skills (`/grill-me`, `/grill-with-docs`, RSI gate 1). Next: `domain-modeling` (via grill-with-docs); the user's own follow-up action after confirming.

## Coverage table (production topic -> phase -> Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Portada (lede, pills, chips, install) | 1 | Portada |
| Cuándo se activa | 1 | Cuándo se activa |
| Cómo funciona: tree, frontier, one round | 1 | Árbol y rondas |
| Ejemplo trabajado: round format, yes accepts, full round | 2 | Formato de una ronda |
| Reglas: facts by agent, no block | 2 | Hechos y sub-agentes |
| Cómo funciona: dependencies; Reglas: decisions are yours | 3 | Dependencias y decisiones |
| Fin de la sesión; Confirmación antes de actuar | 4 | Fin y confirmación |
| Sin nadie al teclado | 4 | Sin nadie al teclado |
| Qué produce; Este deck; source | 4 | Qué produce y fuente |
