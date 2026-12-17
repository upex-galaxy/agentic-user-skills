# Plan: mkd deck

Skill: `mkd` (no `disable-model-invocation`, so Implicit is enabled). Kind: rebuild on the pilot player. 24 slides, 4 phases.

## Cover (§2.1)

| State | Prompt (same fictional argument on every host) |
| --- | --- |
| Explicit | Claude Code / OpenCode `/mkd how to ship the new checkout`, Codex `$mkd ...`, Pi `/skill:mkd ...` |
| Implicit | "I need to decide how to ship the new checkout and I want to see each option with its cost" (same on every host) |

Implicit note names one verified caller: `agent-orchestration` (its conductor cycle sends heavy decisions to an `mkd` deck).

## Entry routes (slide 2)

Person (heavy decision, long report, table of verdicts) and `/agent-orchestration` conductor. The skill never runs from a subagent or routine: they list pendings in their report.

## Phases, tools, carried objects

| Phase | Slides | Tools | Cargo |
| --- | --- | --- | --- |
| 1 Elegir (choose the tool) | Peso, Quién pregunta, Bun | Chat, Terminal | Decisión, release-review |
| 2 Redactar (write the spec) | Ítems, Opciones, Medios, Validación | Editor, Terminal | spec.json, Opciones |
| 3 Mostrar (deck) | Flujo, Decisión, Sin empujones, Tabla y citas | Terminal, MKD (browser deck, new frame `deck`) | release-review |
| 4 Ejecutar (result) | Enviar, Result JSON, Contrato, Combinaciones | MKD, Editor, Chat | Result JSON, Contrato |

Each phase ends with a checkpoint of three questions. Map slides open each phase.

## Coverage table (production slide -> phase -> Detail topic)

| Production topic | Phase | Detail topic |
| --- | --- | --- |
| 1 mkd (cover, install command) | 1 | Portada |
| 2 Cuándo (+ SPD, who may ask) | 1 | Cuándo |
| new: how to invoke | 1 | Cómo invocarlo |
| 3 El modelo del deck | 2 | El modelo del deck |
| 6 Medios | 2 | Medios |
| 5 Decidir sin empujones | 3 | Decidir sin empujones |
| 4 La interfaz | 3 | La interfaz |
| 7 Flujos | 3 | Flujos |
| 8 El resultado (+ Huella) | 4 | El resultado |
