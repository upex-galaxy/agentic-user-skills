# Notes: mkd deck

## Files changed
- `skills/mkd/how-it-works.es.html`, `skills/mkd/how-it-works.en.html`: rebuilt on the pilot player (26 slides, 4 phases: Elegir/Choose, Redactar/Write, Mostrar/Show, Ejecutar/Execute; 4 checkpoints of 3 questions; 9 Detail topics).
- `.deck-fleet/mkd/`: log, plan, notes, feedback, delivery marker, six grids.

## Coverage
All 8 production slides map to Detail topics (kickers lose the old "N de 8" counter; the two kicker mismatches reported by the cover tool are only that counter). Images in the production deck (4 screenshots) are not copied; their captions remain as text in the topics. One new topic, "Cómo invocarlo / How to invoke", follows §2.1. Production cards, tables, lists and the Result JSON block are kept.

## Frames
Reused `chat`, `term`, `edit`. New frame `deck` (a browser window with the MKD decision screen) reuses the `.browser`, `.formbody` and `.entry` styles; no new CSS.

## Checks
- review.cjs: parity true, no errors; 1440 area 0.55 and font 16.7 px; 768 and 390 at least 12 px; no hscroll; only the known `clip station`.
- hop.cjs: every tool change prints From cargo To; no "same" between different apps.
- cover prompts keyed by host (Claude Code `/mkd`, Codex `$mkd`, OpenCode `/mkd`, Pi `/skill:mkd`), Implicit sentence the same on every host, in ES and EN.
- `bun run lint:check`: pass (after `bun install --frozen-lockfile`).

## Untested
- Real iOS/Android devices and Safari/Firefox (only headless Chromium).
- Motion sampling was by `mid.cjs` at 390 for four hops; the other hops were checked by `hop.cjs` labels and reduced-motion screenshots.
