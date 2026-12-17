# Plan: retro deck (rebuild)

Skill: `retro` (55-line SKILL.md, no `disable-model-invocation`, so Implicit stays enabled). Kind: rebuild on the pilot player.

## Phases (4, map slide index in brackets)

| # | Phase | Tools touched | Carried objects |
|---|---|---|---|
| 0 | Leer [3] | Chat → Terminal | `Sesión a41c` |
| 1 | Buscar [7] | Terminal (friction), Terminal (repo checks), Editor (AGENTS.md / CLAUDE.md) | none (same tool changes) |
| 2 | Clasificar [12] | Chat → Editor diff (eslint.config.js) → Editor (CODING_STANDARDS.md) | `Error mecánico` |
| 3 | Entregar [17] | Editor (candidates) → Chat → Editor → Chat | `Lista a41c`, `Candidatos` |

Slides: 3 opening + 4 maps + 12 tool slides + 4 checkpoints = 23, same order in ES and EN.

## Cover (§2.1)
- Explicit: Claude Code `/retro session a41c`, OpenCode `/retro session a41c`, Codex `$retro session a41c`, Pi `/skill:retro session a41c`. Highlighted token `a41c`.
- Implicit: "Haz una retrospectiva de la sesión a41c y propón mejoras al entorno del agente" / "Run a retrospective on session a41c and propose improvements to the agent's environment". Verified caller named: `/agent-orchestration` (conductor-cycle.md: calls `retro` at the close of a wave, applies none).
- `disable-model-invocation`: absent, so the Implicit toggle stays enabled.

## Entry routes and next skills
- Direct: person with `/retro [session]`. Implicit: `/agent-orchestration` at wave close.
- Loads `writing-for-agents` (step 1). Sibling question: `/recursive-self-improvement` (whose fault a skill failure was).

## Coverage table (production topic → phase → Detail topic)

| Production slide | Phase | Detail topic |
|---|---|---|
| 1 Portada | 0 Leer | Portada |
| 2 Cuándo se usa | 0 Leer | Cuándo se usa |
| 3 Cómo funciona | 0 Leer | Cómo funciona |
| (new, §2.1) | 0 Leer | Cómo invocarlo |
| 4 Las siete categorías | 1 Buscar | Las siete categorías |
| 5 Reglas de fondo | 2 Clasificar | Reglas de fondo |
| 6 Qué produce | 3 Entregar | Qué produce |
| 7 Cierre | 3 Entregar | Cierre |
