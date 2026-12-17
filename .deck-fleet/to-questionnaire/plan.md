# Plan: to-questionnaire deck

Base: the approved `wake-on` deck of this repo (pilot player, same repository, tuteo). Production text goes into Detail topics as is.
`disable-model-invocation` is not set in `SKILL.md`, so the cover keeps the Implicit state enabled.

## Phases (4)

| # | Phase | Tools | Carried object | Map slide |
|---|-------|-------|----------------|-----------|
| 0 | Destinatario | Chat (interview about the send), VS Code (`brief.md`, nobody-at-keyboard side route) | `pedido` → `brief.md` | 3 |
| 1 | Necesidad | Chat (what you need back) | `3 decisiones` | 7 |
| 2 | Escribir | VS Code (the `.md` file, 3 frames), Terminal (`ls`, `grep '^### '` coverage check) | `cuestionario.md` | 10 |
| 3 | Entregar | Chat (path report), VS Code (recipient's partial answers), Chat (related skills) | `respuestas.md` | 14 |

Slides: 0 cover, 1 invocation, 2 folder, 3 map 0, 4 chat, 5 edit brief (side route), 6 quiz, 7 map 1, 8 chat, 9 quiz, 10 map 2, 11 edit, 12 term, 13 quiz, 14 map 3, 15 chat, 16 edit, 17 chat, 18 quiz. 19 slides.

## Cover

- Explicit: Claude Code `/to-questionnaire …`, Codex `$to-questionnaire …`, OpenCode `/to-questionnaire …`, Pi `/skill:to-questionnaire …`, keyed by host name.
- Implicit: one plain sentence that matches the description ("a decision you can't fully answer"), same on every host. Via line: recognized from the description; other skills can load it with recipient and gap already named (no verified caller by name: grep of this repo finds none).

## Entry routes and next skills

- Route 1: a person asks directly. Route 2: another skill or a worker loads it with the recipient and the gap already named, which skips the interview (SKILL.md "With nobody at the keyboard"). Upstream artifacts: none. Callers: none verified in the repo.
- Next: the file goes to a person outside the agent. No skill receives it. Sibling interview skills (`grill-me`, `grilling`) cover the case where the user can answer alone.

## Coverage (production topic → phase → Detail topic)

| Production topic (ES/EN slide) | Phase | Detail topic |
|---|---|---|
| 1 Cover: description, UPEX/MIT, model invoked, install command, source | 0 | Portada e instalación |
| 2 Cuándo: someone else holds it, core idea, grill the send | 0 | Cuándo usarla |
| 5 card 3 "Sin nadie al teclado" | 0 | Sin nadie al teclado |
| 3 Cómo funciona: 3 steps, one exchange per step, done when | 1 | Dos preguntas y un archivo |
| 4 Ejemplo: the template, order, each question | 2 | La plantilla del cuestionario |
| 5 cards 1 and 2: where, partial answers | 3 | Qué produce |
| 6 Cierre: related, where the deck lives | 3 | Relacionadas y dónde está este deck |
