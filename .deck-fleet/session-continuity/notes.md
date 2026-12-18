# Notes: session-continuity deck

## Files changed
- `skills/session-continuity/how-it-works.es.html` (new)
- `skills/session-continuity/how-it-works.en.html` (new)
- `.deck-fleet/session-continuity/` (plan, log, notes, feedback, delivery, grids)

## Build
Both files were generated from the test-automation pilot with one script and one ES/EN data structure (lesson 38). 24 slides, 4 phases, 4 checkpoints of 3 questions, 17 Detail topics (6 of them are phase 4). Frames used: `chat`, `term`, `edit`. The `references/` file dialog was removed because the skill has no references folder; the tree has 3 rows (folder, SKILL.md, LICENSE) with its connector CSS adapted.

## Coverage
Every section of SKILL.md maps to a slide and a Detail topic, see `plan.md`. The skill has no references, scripts or evals, so Detail topics are written from SKILL.md only. "Brief del bot" (doc16) and the roles/scope table are Detail-only.

## Checks
- review.cjs: parity true (24/24), no errors, 1440 area 0.55 and font 16.7, 768 font 12.0, 390 font 12.0, no hscroll; only the known `clip station`.
- hop.cjs: every tool change prints `From cargo To`; mid.cjs at slides 5, 9, 15, 20, 21, 22 at 390 shows no ellipsis.
- Cover: every logo in Explicit, Codex then Implicit then Explicit, ES and EN, typed text correct.
- Detail panel: 4 topics of phase 1 open in both languages at 390 and 1440 with no horizontal overflow (after adding `.refSelect select { max-width: 100% }`).
- `bun run lint:check`: pass.

## Untested
- Detail topics of phases 2 to 4 were opened by the review tool only through the slide data, not visually at 390.
- The contact sheets were captured 2.9 s after each jump, so terminal scenes may show the typing animation mid-way; the settled state was checked separately for the gate slide at 390.
- Light theme screenshots were not opened one by one; the review tool covers both themes.
