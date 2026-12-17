# Plan: grill-with-docs deck

Skill: `grill-with-docs` = a SKILL.md of 14 lines that calls the Skill tool twice, for `grilling` (the interview loop) and `domain-modeling` (glossary and ADRs). `disable-model-invocation: true`, so the cover's Implicit state is disabled with the reason. Nobody in this repo calls it (only README and `skills.sh.json` list it); `grill-me` is the sibling that loads only `grilling`.

## Phases (4)

| # | Phase | Decision / output | Tools |
|---|---|---|---|
| 0 | Cargar | Person starts it by name; it loads both skills and finds the project's glossary and ADR folder (existing format wins, defaults `GLOSSARY.md` and `docs/adr/`, `GLOSSARY-MAP.md` = several contexts) | chat, terminal |
| 1 | Preguntar | Design tree, frontier asked as one numbered round with a recommended answer each; facts go to a sub-agent, decisions to the person | chat, terminal |
| 2 | Afilar | Challenge a term against the glossary, stress it with a scenario, cross-check the code, write the glossary entry inline | chat, terminal, editor |
| 3 | Registrar | ADR only if hard to reverse + surprising + real trade-off; frontier empty and the person confirms; no-one-at-the-keyboard route writes a report; combinations | editor, chat |

## Carried objects (cargo labels, 15 chars max)

GLOSSARY.md, Q2 · código, cancelOrder, Cancellation, ADR 0002, Propuestas, report.md.

## Cover (§2.1)

- Explicit: Claude Code `/grill-with-docs checkout in installments`, Codex `$grill-with-docs ...`, OpenCode `/...`, Pi `/skill:grill-with-docs ...`.
- Implicit: disabled, reason "Solo explícita: esta skill no se activa sola" / "Explicit only: this skill never triggers on its own" (SKILL.md frontmatter `disable-model-invocation: true`, `agents/openai.yaml` `allow_implicit_invocation: false`).

## Entry routes and next skills

Entry: a person by name; a worker or routine that a person told to run it (walks the same tree, takes recommended answers). No skill calls it. Next: `grill-me` (same interview, no docs), `grilling`, `domain-modeling` (each usable alone), the project's own planning after the person confirms.

## Slides (23)

0 cover, 1 entry, 2 folder, 3 map Cargar, 4 chat Invocación, 5 term Contexto, 6 quiz, 7 map Preguntar, 8 chat Ronda 1, 9 term Hecho, 10 chat Ronda 2, 11 quiz, 12 map Afilar, 13 chat Término, 14 term Código, 15 edit Glosario, 16 quiz, 17 map Registrar, 18 edit ADR, 19 chat Cierre, 20 edit Sin nadie, 21 chat Combinaciones, 22 quiz.

## Coverage: production topic → phase → Detail topic

| Production slide | Phase | Detail topic |
|---|---|---|
| Portada (purpose, license, invocation, install) | 0 Cargar | 1 · Portada |
| Cuándo se usa (when, why manual, loads grilling and domain-modeling) | 0 Cargar | 2 · Cuándo se usa |
| Cómo funciona (design tree, frontier, facts, domain checks) | 1 Preguntar | 1 · Cómo funciona |
| Ejemplo (round format, glossary entry, challenge sentence) | 2 Afilar | 1 · Ejemplo |
| Reglas y salida (glossary, ADRs, location, nobody at the keyboard) | 3 Registrar | 1 · Reglas y salida |
