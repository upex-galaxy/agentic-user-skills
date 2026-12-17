# Notes: humanizer deck

## Files changed
- `skills/humanizer/how-it-works.es.html`, `skills/humanizer/how-it-works.en.html` (rebuilt, 15 slides each, 3 phases, 3 checkpoints of 3 questions, 6 Detail topics).
- `.deck-fleet/humanizer/` (plan, log, grids, notes, feedback, delivery).

## Build
Both files come from the approved `test-automation` pilot player (CSS, `screenFor`, `transfer`, map, breadcrumb, `#reader`). Only data changed: `slides`, `phases`, icons, cover prompts (keyed by host, token derived per prompt), the origin and folder sections, and the Detail templates. Fleet lessons 1, 3, 18 and 20 are applied as an override style block (the pilot has not got them yet); the diff gutter widens at 720 px. The `files` dialog and its handlers are removed: this skill has no `references/` folder.

## Coverage (production topic, phase, Detail topic)
| Production slide | Phase | Detail topic |
|---|---|---|
| 1 Portada, source, license, install | cover | Portada y fuente |
| 2 Cuando se activa | 1 Detectar | Cuándo se activa |
| 3 Cómo funciona (scan, rewrite, preserve; stable ids; one file) | 1 Detectar | Cómo funciona |
| 4 Los patrones (7 families) | 1 Detectar | Los patrones |
| 5 Ejemplos del propio skill | 2 Reescribir | Ejemplos del propio skill |
| 6 Reglas del dueño y dónde queda | 3 Entregar | Reglas del dueño y cierre |
Every row, table cell and note of the production deck is in a topic (text copied as is, except the two changes in `feedback.md`).

## Narrative
Cover (explicit and implicit, four hosts) > invocation (direct and by `content-brief`, `technical-writing`, `show-me-your-work`) > folder tree (6 nodes) > 3 phases: Detectar (chat request, editor scan with rule ids), Reescribir (editor rewrite line by line, diff of a dense sentence, rule 33), Entregar (final text, hand back to callers). Example text is fictional and labelled EJEMPLO.

## Verified
`review.cjs`: parity true (15 and 15, same kinds and phases), no page errors, no external requests; 1440 pane area 0.55 and min font 16.7 px; 768 and 390 min font 12 px; no hscroll; only the known `clip station` finding. `hop.cjs`: Chat to VS Code (cargo `borrador`) and VS Code to Chat (cargo `texto limpio`) print "From cargo To". Cover clicked on every logo in Explicit, then Codex Implicit and back, ES and EN: Codex shows `$humanizer README.md`, Pi `/skill:humanizer README.md`. All three checkpoints answered through the keyboard: 3 / 3 in both languages. `bun run lint:check` passes after `bun install --frozen-lockfile`.

## Untested
Safari and Firefox (Chromium only), real touch devices, screen readers, print. `bun run test` and `types:check` were not run (nothing in them reads decks).
