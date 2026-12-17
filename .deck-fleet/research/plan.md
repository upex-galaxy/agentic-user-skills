# Plan: research deck

Skill: `research` (21-line SKILL.md; no `disable-model-invocation`, so Implicit is enabled). Built on the sprint-testing pilot player. Kind: rebuild. ES uses tuteo, no opening ¿ ¡.

## Phases (4) and tools
| # | Phase | Tools (frames) | Carried object |
|---|---|---|---|
| 0 | Delegar | chat (with / without background agent) | the question |
| 1 | Investigar | web (official docs vs third-party), term (first-party API / source) | `60 por minuto` |
| 2 | Escribir | edit (findings.md with sources, unverified mark), term (find the convention, save) | `rate-limits.md` |
| 3 | Entregar | term (done-when checks), chat (report with path) | path and doubts |

Slides: 3 opening + 4 maps + 7 tool slides + 4 checkpoints = 18. Maps at 3, 6, 10, 14.

## Cover (§2.1)
- Explicit: Claude Code and OpenCode `/research <question>`, Codex `$research <question>`, Pi `/skill:research <question>`.
- Implicit: "Investiga a fondo cómo limita las peticiones la API de pagos, contra la documentación oficial, y deja los hallazgos en un archivo". The agent recognizes it by the `description`. No other skill calls `research` today (searched the repo), so no caller is named.
- `disable-model-invocation` not set: Implicit enabled.

## Entry routes and next skills
- Direct: a person asks for research. Implicit: the agent matches the description (topic to research, docs/API facts, reading to delegate). No verified upstream caller.
- Next skills: none; the skill loads no other skill. The output is a repo file other work can read.

## Coverage (production topic -> phase -> Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Portada (name, purpose, MIT/Pocock, install, invocation) | 0 | Portada |
| Cuándo se activa (3 triggers, fresh context) | 0 | Cuándo se activa |
| Cómo funciona (3 jobs, primary sources, no background agent) | 1 | Cómo funciona |
| Reglas (done when) | 3 | Reglas |
| Salida (where it saves, related) | 3 | Salida |
New topic (derived from SKILL.md): Cómo invocarlo (phase 0).
