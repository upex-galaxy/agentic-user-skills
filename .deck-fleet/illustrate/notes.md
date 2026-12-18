# Notes: illustrate deck

## Files changed
- `skills/illustrate/how-it-works.es.html` (new)
- `skills/illustrate/how-it-works.en.html` (new)
- `.deck-fleet/illustrate/*` (plan, log, notes, feedback, delivery, grids)

## Shape
21 slides, 4 phases (Entender/Frame, Forma/Form, Escribir/Write, Cerrar/Finalize), three checkpoints questions each, 20 Detail topics (5 + 6 + 6 + 3).
Frames: chat (neutral `Chat`), term, edit, plus a new `page` frame (a built page in the browser). Hops: Chat→Terminal (notes/), Terminal→Chat (flow), Editor→Terminal (page.js), Terminal→Browser and Browser→Chat (index.html).
Cover: Explicit `/illustrate` (Claude Code, OpenCode), `$illustrate` (Codex), `/skill:illustrate` (Pi); Implicit enabled (SKILL.md has no `disable-model-invocation`). No other skill in this repo calls illustrate, so the implicit note names the delegation by brief instead of a caller.

## Coverage (source → Detail topic)
SKILL.md → Visión general; Invocación y límites. audience.md → Lector. teaching-guide.md → Guía de enseñanza; Voz del robot. isolated-run.md → Ejecución aislada. forms.md → Formas. presets.md + presets/concept.md → Presets. presets.md looks → Miradas. lumen.md → Lumen. cli/index.ts usage → Comandos de la CLI. page-js.md → Contrato de page.js. kit.md → Kit: diagramas / movimiento y layouts / componentes e iconos. rules.md → Reglas. scroll.md → Formato scroll. finalize.ts → Finalize y el recibo. verify.md → Verificar a mano. Delivery rules + redirects → Entrega y otras skills. Every reference file is covered; the 11 reference files also appear in the `references/` dialog.

## Verified
review.cjs: parity true, no errors, pane area 0.55 at 1440 (font 16.7), 0.36 at 768, 0.40 at 390 (font 12), no hscroll; only the known `clip station`. Hops read at 390 (no ellipsis). All logos and the Explicit/Implicit toggle typed text read in ES and EN. Detail panel read at 390 light and 1440 dark. No external request, no page error.
Terminal examples use real output of the CLI run on a sample page (`guide`, `new`, `build` warning, `finalize` receipt).

## Not tested
Light-mode full grid (light checked on the cover/Detail only through review.cjs), real phones, Safari/Firefox, reduced-motion handoff sampling beyond the tool runs, `bun run lint:check` covers no HTML so it says nothing about the decks.
