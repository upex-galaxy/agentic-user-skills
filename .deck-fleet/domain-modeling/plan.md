# Plan: domain-modeling deck (rebuild on the presentation standard)

Base: the test-automation pilot player (CSS, JS, icons, `screenFor`, `transfer`, map, breadcrumb, `#reader`, checkpoints). Data replaced: slides, phases, topics, cover, origin, folder tree.

## Phases (4)
| # | Phase | Topic line | Tools | Carried object |
|---|---|---|---|---|
| 1 | Desafiar | Glosario y lenguaje difuso | editor (GLOSSARY.md), chat | `Cancelación` |
| 2 | Probar | Escenarios y código | chat, terminal | `Cancelación` |
| 3 | Escribir | Glosario en línea | terminal (where), editor (GLOSSARY.md), chat | `GLOSSARY.md` |
| 4 | Decidir | ADRs y trabajo sin nadie | chat, editor (ADR), chat (report) | `ADR-0003` |

Slides (21): cover, invocation, files, map1 (2 reveals), [editor glossary, chat challenge], quiz1, map2, [chat scenarios, terminal code cross-check], quiz2, map3, [terminal where, editor term, chat what stays out], quiz3, map4, [chat three gates, editor ADR, chat nobody at keyboard, chat with other skills], quiz4. Three questions per checkpoint.

## Cover (§2.1)
`disable-model-invocation` is NOT set in domain-modeling SKILL.md, so Implicit is enabled.
- Explicit: `/domain-modeling aclara qué es una cancelación` (Claude Code, OpenCode), `$domain-modeling ...` (Codex), `/skill:domain-modeling ...` (Pi). EN: `clarify what a cancellation is`.
- Implicit (all hosts): "Estamos discutiendo qué significa cancelación en este código y quiero fijarlo en el glosario" (matches description: codebase terminology, glossary). Via line names verified caller `/grill-with-docs` (a manual skill that calls the Skill tool for grilling and domain-modeling).

## Entry routes and next skills
- Direct: a person talks terminology, glossary or ADR. Caller: `/grill-with-docs` (manual only, calls it together with `/grilling`). Mode without a person: worker, routine or subagent ("With nobody at the keyboard"). Merely reading the glossary is not this skill.
- Receivers: the glossary and ADRs are read by any later agent or person; `/grill-with-docs` keeps interviewing with the result.

## Coverage (production topic -> phase -> Detail topic)
| Production slide | Phase | Detail topic |
|---|---|---|
| 1 Portada (name, source, lede, invocation + install chips) | 1 | doc1 Portada |
| 2 Cuándo se activa | 1 | doc2 Cuándo se activa |
| 3 En la sesión (six moves + 2 examples) | 2 | doc3 En la sesión |
| 4 Qué escribe y dónde (two trees + note) | 3 | doc4 Dónde escribe |
| 5 Reglas (GLOSSARY.md, ADR three gates, optional sections) | 4 | doc5 Reglas |
| 6 Cierre (nobody at the keyboard + deck location) | 4 | doc6 Cierre |
Production text is copied as is. Exception: the deck location line carries a machine path (`~/.agents/skills/...`), replaced by "next to SKILL.md" (CONFLICT, lesson 16).
