# Notes · content-teardown deck

## Files changed
- `skills/content-teardown/how-it-works.es.html`, `skills/content-teardown/how-it-works.en.html` (rebuilt on the test-automation pilot player, with the lesson 18-29 fixes already in the pilot).
- `.deck-fleet/content-teardown/` (plan, log, grids, notes, feedback, delivery).

## Shape
28 slides, 4 phases (Preparar/Prepare, Extraer/Extract, Leer/Read, Usar/Use), 4 checkpoints of 3 questions, 12 Detail topics (4/4/2/2 per phase). Tools: Terminal, Chat, Browser (Instagram login), VS Code. Hops: Terminal→Chat, Terminal→Browser→Terminal, VS Code→Chat, Chat→VS Code→Chat→Terminal→VS Code→Chat.

## Coverage
Every old slide (cover, when used, levels, flow, Instagram, requirements) is a Detail topic with its text as is. New topics from SKILL.md: Running it, Known traps (gotchas.md), Reading the layers, Third-party data, Using it in the project, Feeding the gotchas.

## Checks
review.cjs: parity true, no errors, 1440 area 0.55 and min font 16.7, 768/390 min font 12, no hscroll, no clip except the known station one. hop.cjs prints From cargo To for every change. Cover prompts verified for all four logos in both toggle states, ES and EN. `bun run lint:check` passes.

## Untested
Real keyboard focus order on a physical phone; Safari/Firefox (only Chromium headless). No external services touched.
