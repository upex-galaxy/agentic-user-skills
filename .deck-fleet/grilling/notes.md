# Notes: grilling deck

## Files changed
- `skills/grilling/how-it-works.es.html` (rebuilt on the test-automation pilot player)
- `skills/grilling/how-it-works.en.html` (same slide order, phase IDs, reveal counts, correct answers)
- `.deck-fleet/grilling/` (plan, log, evidence, feedback, delivery)

## Shape
20 slides, 4 phases (Mapear/Map, Preguntar/Ask, Resolver/Resolve, Cerrar/Close), 3 questions per checkpoint. Tools: Chat (chat and the new `tree` frame), Terminal (sub-agent fact lookup), VS Code (run notes for the unattended mode). Hops: Chat to Terminal, Chat to VS Code, VS Code to Chat. ES uses tuteo, no opening ? or !.

## Coverage summary
Every production slide (cover, trigger, tree and rounds, round format, rules, closing) maps to nine Detail topics (see `plan.md` for the table). Production text copied as is, except the machine path in "Este deck" (CONFLICT in `feedback.md`). The Detalle for a map or checkpoint opens the first topic of its phase.

## Checks run
`review.cjs` ES/EN parity true, no errors; 1440 pane area 0.55, min font 16.7; 768 and 390 min font 12; no hscroll; only the known `clip station` finding. `hop.cjs`: Chat to Terminal ("Hecho Q1"), Chat to VS Code ("Supuestos"), VS Code to Chat ("Resultado"); the rest are Chat to Chat. Cover: every logo in Explicit, then Codex, Implicit, Explicit again, in ES and EN: typed text correct (`/`, `$`, `/skill:`). Detail opened on every non-open slide in both languages without errors. `bun run lint:check` exit 0.

## Not tested
Safari and Firefox, real touch devices, forced-colors mode, screen readers, 1440 light mode by eye beyond the Detail panel capture, motion-enabled hops beyond the 1.5 s phone capture (reduced motion was used for the grids).
