# Notes: codex-cloud deck

Files changed: `skills/codex-cloud/how-it-works.es.html`, `skills/codex-cloud/how-it-works.en.html` (new), plus this `.deck-fleet/codex-cloud/` folder.

Method: both files were generated from one ES/EN Python data file on top of the approved antigravity-cloud deck of this repo (same cloud family, single-file skill). Every substitution was asserted. 24 slides, 4 phases (Preparar, Crear, Variables, Ejecutar), 9 Detail topics, 3-question checkpoint per phase.

Coverage: every SKILL.md section maps to a phase and a Detail topic (see plan.md). Detail topics are written from SKILL.md (no production deck existed).

Verified: `review.cjs` parity true, no errors, ES and EN; area 0.55 and min font 16.7 at 1440, 12 at 768 and 390, no hscroll, only the known `clip station`. `hop.cjs` prints From cargo To for every tool change. Cover typed text checked for every logo in Explicit and Implicit, ES and EN (Codex shows `$`, Pi `/skill:`). Detail panel checked at 390 (no overflow). No external requests, no console errors. `bun run lint:check` passes.

Untested: real devices, Safari/Firefox, a screen reader. The dialog-open keyboard path was not re-tested beyond the base deck.
