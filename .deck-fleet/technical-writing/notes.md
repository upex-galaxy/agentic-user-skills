# Notes: technical-writing deck

## Files changed
- `skills/technical-writing/how-it-works.es.html` (rebuilt)
- `skills/technical-writing/how-it-works.en.html` (rebuilt)
- `.deck-fleet/technical-writing/*` (evidence, removed before merge)

## Shape
20 slides in both languages: cover, origin, folder, then four phases (map, tool slides, checkpoint): Pick the mode (Chat, VS Code), Write to the reader (VS Code, 2 slides), One reading (VS Code diff, Chat with humanizer), Verify and deliver (Terminal, GitHub PR, Chat handoff). Map slides at 3, 7, 11, 15. Six Details topics, one to three per phase.
Hops: Chat to VS Code, VS Code to Chat, Terminal to GitHub, GitHub to Chat (`hop.cjs` prints from, cargo, to; the rest are map entries or same-app steps).

## Coverage (production topic → phase → Details topic)
| Production topic | Phase | Details topic |
|---|---|---|
| Cover: purpose, source, license, invocation, install | 1 | Portada / Cover |
| When it triggers: three rules, triggers on, does not apply to | 1 | Cuándo se activa / When it triggers |
| Layer 1 Diátaxis, four modes, do not mix | 1 | Capa 1 · Diátaxis |
| How it works: four layers, layers 2 to 4 | 2 | Las cuatro capas / The four layers |
| Example: before and after | 3 | Antes y después / Before and after |
| Close: humanizer, PRs and commits, deck location | 4 | Voz, PRs y relacionadas |
`cover.cjs` against the old pair: only the old slide counters ("1 de 6") and the machine-path line are not copied verbatim.

## Checks run
- `review.cjs`: parity true (20/20, kinds and phases), no errors, pane area 0.55 at 1440 and minimum font 16.7 px; 12.0 px at 768 and 390; no hscroll; only the known `clip station`.
- Walk script (reduced motion): all four logos typed in Explicit, Codex then Implicit then Explicit, every Next to the end, all checkpoints answered, Details opened on every slide, no console error, no external request, ES and EN.
- Handoff token at 390 and 768: moves 90 to 170 px between 0.9 s and 2.0 s, no ellipsis.
- Looked at: cover in both toggle states and the four logos, one map per phase, every tool frame, the four hops mid-travel at 390, a checkpoint, the Details panel at 390 and 1440 (light and dark), light theme grids.
- `bun run lint:check`: pass.

## Not tested
- Real touch devices, Safari and Firefox (Chromium only).
- Motion-enabled playback beyond `mid.cjs` samples and the token measurement; full-run timing was not recorded.
- Printing and forced-colors.
