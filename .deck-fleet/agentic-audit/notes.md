# notes agentic-audit
Files changed: `skills/agentic-audit/how-it-works.{es,en}.html` (rebuilt on the test-automation pilot player), plus this folder.
- 26 slides, 4 phases (Resolver, Reunir, Verificar, Entregar), 4 checkpoints of 3 questions. ES and EN: same order, phase ids, reveal counts, routes and correct answers (review.cjs parity true).
- Cover: Explicit/Implicit toggle, prompts keyed by host (Claude Code `/`, Codex `$`, OpenCode `/`, Pi `/skill:`). Implicit enabled: the skill does not set `disable-model-invocation`. No verified caller exists, so the implicit line names none.
- New frames in `screenFor`: `tier` (finding tiers) and `score` (axis score bars, overall 3.7), both in an "Informe / Report" window. Reused: `chat`, `term`, `edit`, `web`.
- Coverage: cover.cjs reports 7 of 7 production sections accounted for in 7 Detail topics. One line differs on purpose (the deck path, see feedback CONFLICT).
- Checks: review.cjs no errors, 1440 pane area 0.55 and font 16.7 px, 768 and 390 font 12 px, no hscroll; only the known `clip station` finding. hop.cjs: every adjacent tool change prints `From cargo To`. No ellipsis in the handoff token at 390 and 768. `bun run lint:check` passes. Lessons 1 to 17 applied.
- Not tested: real devices, browsers other than Chromium. Grids show every slide at its last step (dark, every fifth slide light) plus the Implicit cover.
