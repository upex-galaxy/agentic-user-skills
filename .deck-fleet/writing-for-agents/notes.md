# Notes: writing-for-agents deck

Files changed: `skills/writing-for-agents/how-it-works.{es,en}.html` (rebuilt on the test-automation pilot player, 25 slides, 4 phases, 9 Detail topics), `.deck-fleet/writing-for-agents/*`.

Coverage: every production slide maps to a Detail topic (see plan.md). The 6 lever cards are split across topics 6 and 8; the production text is copied as is. `cover.cjs` reports only slide counters and one machine-path line as missing.

Checks: review.cjs parity true, no errors; area 0.55 at 1440, min font 16.7 at 1440 and 12 at 768/390; no hscroll; only the known `clip station`. hop.cjs prints "From cargo To" for every tool change. Cover prompts verified per logo and toggle in both languages. `bun run lint:check` passes.

Untested: real devices, Safari/Firefox, reduced-motion manual walk (reduced mode used for screenshots). Kit pulled at d774116 (lessons up to 29 applied or not applicable).
