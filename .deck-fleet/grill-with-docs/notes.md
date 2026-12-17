# Notes: grill-with-docs

Files changed: `skills/grill-with-docs/how-it-works.es.html`, `how-it-works.en.html` (rebuilt on the pilot player, 23 slides, 4 phases: Cargar, Preguntar, Afilar, Registrar; 4 checkpoints of 3 questions). Folder `.deck-fleet/grill-with-docs/` (removed by the conductor before merge).

Tools shown: chat, terminal, editor (VS Code frame). Hops: chat to terminal, terminal to chat, terminal to editor, editor to chat, chat to editor, editor to chat. Cargo labels are at most 12 characters.

Coverage: all five production slides are Detail topics (Portada and Cuándo se usa in phase 1, Cómo funciona in 2, Ejemplo in 3, Reglas y salida in 4). `cover.cjs` reports only the slide counters in kickers ("2 de 5") and the machine path line as not copied, both intended (see feedback.md).

Cover: Explicit state with Claude Code `/`, Codex `$`, OpenCode `/`, Pi `/skill:` prompts keyed by host (checked); Implicit disabled with the reason, always visible under the prompt.

Verified: review.cjs parity true, no errors, area 0.55 at 1440 (font 16.7), 0.36 at 768 and 0.40 at 390 (font 12), no hscroll; hop.cjs; Detail panel and light theme looked at in both languages; reduced motion used for stills. `bun run lint:check` passed.

Untested: real motion capture beyond one `mid.cjs` frame per hop; Safari and Firefox; the EN deck was checked by tools and a few screenshots, not every slide by eye; the quiz retry and restart paths come unchanged from the pilot.
