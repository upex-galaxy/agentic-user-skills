# Plan · teach deck (rebuild)

Source: `skills/teach/` (SKILL.md 151 lines, four `*-FORMAT.md`, `agents/openai.yaml`, LICENSE). `disable-model-invocation: true`, and `agents/openai.yaml` sets `allow_implicit_invocation: false`.

Callers and receivers (searched the repo for `teach`): no skill calls `/teach` and no skill hands it work. `illustrate`, `explain` and `technical-writing` only use the word. So the Invocation slide shows a person (direct) and an agent without a person (reaches the "nobody at the keyboard" rule and does not start a series). Combinations on the last phase are manual and said so.

## Cover (§2.1)
- Explicit: `/teach SQL joins` (Claude Code, OpenCode), `$teach SQL joins` (Codex), `/skill:teach SQL joins` (Pi). Fictional topic: SQL joins.
- Implicit: **disabled**, with the reason "Solo explícita: esta skill no se activa sola" / "Explicit only: this skill never triggers on its own".

## Phases (4, shared map)
| # | Phase | Tools | Carried object | Decision / output |
|---|---|---|---|---|
| 0 | Fundar · misión y fuentes | Chat, editor (MISSION.md, RESOURCES.md), editor (NOTES.md side route) | `MISSION.md` | Mission empty → interview first. No learner present → stop at NOTES.md |
| 1 | Elegir · zona y fuente | Terminal (learning-records, assets), Chat (topic), Browser (primary source) | `LR-0002`, `RESOURCES.md` | What fits the zone of proximal development; knowledge from sources, never from memory |
| 2 | Enseñar · la lección | Editor (assets, lesson file), Browser (lesson + quiz), Chat (follow-up, community) | `0001-inner-join` | One lesson, one win, feedback loop, wisdom delegated to a community |
| 3 | Fijar · registro y cierre | Editor (reference, glossary, learning record), Chat (mission change), Chat (session close) | `LR-0003`, `MISSION.md` | Records with evidence; mission change confirmed first; combinations with other skills |

Slides (23): 0 cover, 1 invocation, 2 folder, 3 map, 4-6 phase 0, 7 quiz, 8 map, 9-11 phase 1, 12 quiz, 13 map, 14-16 phase 2, 17 quiz, 18 map, 19-21 phase 3, 22 quiz. Checkpoints: 3 questions each.

## Entry routes and next skills
Entry: a person runs `/teach <topic>`. No verified implicit caller. Next: the learner runs `/teach` again (next session reads `learning-records/`). Manual combinations (condition: the person asks, `teach` does not call them): `/research` for sources, `/illustrate` or `/explain` for a visual lesson.

## Coverage table (production topic → phase → Detail topic)
| Production slide (ES/EN) | Phase | Detail topic |
|---|---|---|
| 1 Portada (lede, manual chip, install command) | 0 | doc1 Portada |
| 2 Cuándo se usa (4 cards) | 0 | doc2 Cuándo se usa + cómo se invoca |
| 3 El workspace (file list) | 0 | doc3 El workspace |
| 4 Cómo funciona (flow + "Si no hay misión") | 0 | doc4 De la misión a la comunidad |
| 4 Cómo funciona (ZDP card) | 1 | doc5 Zona de desarrollo próximo |
| 5 Cómo es una lección (6 cards) | 2 | doc6 Reglas de una lección |
| 6 Fluidez y retención (table, 2 cards) | 2 | doc7 Fluidez y retención |
| 7 Ejemplo trabajado (3 templates, 3 cards) | 3 | doc8 Ejemplo trabajado |
| 8 Cierre (4 cards) | 3 | doc9 Registros, misión y dónde queda |
