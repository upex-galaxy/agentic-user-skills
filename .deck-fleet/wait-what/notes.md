# Notes · wait-what deck

## Files changed
- `skills/wait-what/how-it-works.es.html`
- `skills/wait-what/how-it-works.en.html`

Built from the test-automation pilot player (CSS, player script, frames, map, `transfer`, `#reader`) by a script; only content and data changed. Both decks have 20 slides: cover, invocation (3 reveals), folder tree (4 reveals), then four phases (Ask, Find, Re-pitch, Close), each with a map, tool slides and a three-question checkpoint.

## Narrative
- Cover: explicit prompts keyed by host (`/wait-what`, `$wait-what`, `/wait-what`, `/skill:wait-what`). The Implicit toggle is shown disabled with its reason (the skill sets `disable-model-invocation: true`).
- Invocation: the person is the only caller. The previous agent message is an input, not a caller. No other skill in the repo calls it (search found only README, AGENTS, plugin.json, skills.sh.json).
- Tools: Chat, VS Code (SKILL.md, openai.yaml, GLOSSARY.md), Terminal (single glossary, map, none).
- Related skills shown with their condition: `/domain-modeling` (creates the glossary), `/grill-with-docs` (writes it while interviewing), `/technical-writing` (docs standard, not the agent message).

## Coverage
| Production topic | Phase | Detail topic |
|---|---|---|
| Portada | 1 Pedir / Ask | Portada / Cover |
| Cuándo se usa | 1 | Cuándo se usa / When to use it |
| De dónde sale el vocabulario | 2 Buscar / Find | same name |
| Qué le pide al agente | 3 Re-plantear / Re-pitch | same name |
| Cierre | 4 Cerrar / Close | Cierre / Close |
All production text is copied as is except the CONFLICT in feedback.md.

## Untested
- Real devices (only headless Chromium at 1440x900, 768x1024, 390x844).
- Firefox and Safari.
- Motion-enabled phone hops were sampled with `mid.cjs` on three slides only; the other hops follow the same code path.
