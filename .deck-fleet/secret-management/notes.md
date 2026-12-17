# Notes: secret-management deck

## Files changed
- `skills/secret-management/how-it-works.es.html` (rebuilt)
- `skills/secret-management/how-it-works.en.html` (rebuilt)
- `.deck-fleet/secret-management/` (plan, log, notes, feedback, delivery marker, six contact sheets)

## Shape
- 23 slides in both languages: 3 opening, 4 phases (Detect, Set up, Rotate, Share), each with a map, tool frames and a 3-question checkpoint.
- Tool frames: Chat, Terminal, VS Code (existing) plus two new frames built on existing CSS classes: `vault` (1Password item, value always concealed) and `settings` (GitHub repository secrets, Claude cloud environment).
- Hops checked with `hop.cjs`: Chat to Terminal (`file:KEY`), Chat to 1Password (`op://demo-dev`), 1Password to VS Code (`DB_PASSWORD`), VS Code to Terminal (`.env.op`), Chat to 1Password (`password`), 1Password to Terminal (`demo-ci`), GitHub to Claude (`CI token`), Claude to Chat (`report`). No ellipsis at 390 on the sampled hops.
- 13 Detail topics per language (4, 3, 2, 4 per phase). Production text (cover, Cuándo, Reglas, Cómo funciona, Comprueba sin verlo, Límites, Este deck) copied as is; topics written from the skill sources: audit table and exposure order, human-step hand-off table, rotation, agent cache pattern, CI, cloud routes.

## Coverage (production topic to phase to Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Cover (intro, install, source) | 1 | Portada |
| Cuándo | 1 | Cuándo hay un secreto cerca |
| Reglas | 1 | Reglas que siempre cumple (plus the nine rules of SKILL.md) |
| Cómo funciona (4 of 6) | 2 | Carga solo el archivo que necesitas (plus the situation table) |
| Comprueba un secreto sin verlo | 2 | Comprueba sin verlo (plus the safe-check table) |
| Límites | 4 | Lo que no protege |
| Este deck | 4 | Este deck (path replaced, see feedback) |
`cover.cjs` reports only the slide counters, one eyebrow label and the machine path as unmatched.

## Verification
- `review.cjs`: parity true (23/23, kinds, phases), no errors, no `hscroll`, no `clip` other than the known `clip station`. 1440: pane area 0.55, min font 16.7 px. 768 and 390: min font 12 px.
- `grid.cjs` (own script): every reveal of every slide in dark, then light, at 1440, 768 and 390, ES and EN: no page errors, no console errors, no horizontal scroll, no external request.
- Cover: every logo clicked in Explicit, then Codex, Implicit, Explicit again, ES and EN: typed text matches section 2.1 each time (`/`, `$` for Codex, `/skill:` for Pi).
- Detail: opened on every non-opening slide in both languages (4, 3, 2 or 4 topics, text present).
- `bun install --frozen-lockfile` then `bun run lint:check`: clean.

## Untested
- Real devices and Safari/Firefox (Chromium only).
- Motion-enabled travel was sampled with `mid.cjs` on slides 9, 15, 20 only; reduced-motion was checked on every slide.
- Windows and Linux (the deck is static HTML; the skill states its own Windows and Linux steps are untested).
