# Plan: grill-me deck

Skill: alias (3 files: SKILL.md, agents/openai.yaml, LICENSE) that tells the agent to call `grilling`. `disable-model-invocation: true`, so Implicit is disabled on the cover.

## Phases (3, 17 slides)
| # | Phase | Tools | Carried object |
|---|---|---|---|
| 1 | Llamar / Call | Chat, editor (SKILL.md, openai.yaml), terminal (Skill tool) | `grill-me`, `grilling` |
| 2 | Rondas / Rounds | Chat (rounds), terminal (sub-agent) | `Q1 · Q2`, `sub-agente` |
| 3 | Cerrar / Close | Chat, editor (run-notes.md), chat | `plan SSO`, `run-notes.md`, `grill-with-docs` |

## Cover
- Explicit: `/grill-me migrar el login a SSO` (Claude Code, OpenCode), `$grill-me ...` (Codex), `/skill:grill-me ...` (Pi).
- Implicit: disabled, reason "Solo explícita: esta skill no se activa sola".

## Entry routes and next skills
Entry: a person with `/grill-me` only (model blocked; no skill calls it). Next: `/grill-with-docs` (grilling + domain-modeling), `grilling` direct (recursive-self-improvement Gate 1 uses its question style).

## Coverage (production topic → phase → Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Portada | 1 | Portada |
| Cuándo + Qué contiene | 1 | Cuándo se usa |
| Cómo funciona (ciclo, frontera, hechos) | 2 | Cómo funciona |
| Ejemplo de ronda | 2 | Ejemplo de ronda |
| Cierre + Relacionadas | 3 | Cierre y relacionadas |
| (new) grilling "nobody at the keyboard" | 3 | Sin nadie al teclado |
