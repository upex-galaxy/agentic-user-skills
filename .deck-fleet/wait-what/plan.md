# Plan · wait-what deck

Skill: one paragraph, manual (`disable-model-invocation: true`, `allow_implicit_invocation: false`). Base: test-automation pilot player, copied by a build script; own slides, frames and Detail topics.

## Cover
- Explicit prompts keyed by host: Claude Code `/wait-what`, Codex `$wait-what`, OpenCode `/wait-what`, Pi `/skill:wait-what`. Highlighted token: `wait-what`.
- Implicit state: shown disabled, reason "Solo explícita: esta skill no se activa sola" / "Explicit only: this skill never triggers on its own".

## Entry routes
Person types `/wait-what` after an agent message that did not land (direct). The previous message is an input artifact, not a caller. No verified caller: the repo search finds no skill that calls it.

## Phases (4)
| # | Phase | Tools | Carried object |
|---|---|---|---|
| 0 | Pedir / Ask | Chat, VS Code (frontmatter, openai.yaml) | `/wait-what` |
| 1 | Buscar / Find | Terminal (single, map, none), VS Code (GLOSSARY.md) | `GLOSSARY.md` |
| 2 | Replantear / Re-pitch | VS Code (SKILL.md three rules), Chat (re-pitch, no glossary) | `SKILL.md`, `outbox` |
| 3 | Cerrar / Close | Chat (read result, ask again, related skills) | `glosario` |

Checkpoint after every phase, three questions each. Related skills: domain-modeling (creates GLOSSARY.md and GLOSSARY-MAP.md), grill-with-docs (writes glossary while it interviews), technical-writing (docs standard that includes STE).

## Coverage (production topic -> phase -> Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Portada (cover, install command, license) | 0 | Portada |
| Cuándo se usa (yes/no, idea) | 0 | Cuándo se usa |
| Qué le pide al agente (three requests) | 2 | Qué le pide al agente |
| De dónde sale el vocabulario (one / several / none) | 1 | De dónde sale el vocabulario |
| Cierre (minimal skill, related, deck path) | 3 | Cierre |
