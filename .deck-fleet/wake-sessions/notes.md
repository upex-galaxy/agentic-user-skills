# Notes: wake-sessions deck

## Files changed
- `skills/wake-sessions/how-it-works.es.html`, `how-it-works.en.html` (rebuilt on the test-automation pilot player, 28 slides, 4 phases, 17 Detail topics each).
- `.deck-fleet/wake-sessions/*` (plan, log, evidence).

## Coverage
Every text block of the old 6-slide decks is in a Detail topic as is (topics 1, 2 partly, 3, 9, 13, 16). `cover.cjs` reports 4 "missing" fragments: they sit inside the Cover topic callout, merged in one paragraph with bold tags, so the text is present. SKILL.md content the old deck lacked was added to topics 2, 4-8, 10-12, 14, 15, 17 (states, evidence rule, checks, cache gate, close candidates and ghost entries, canary table, status request, follow-up, hard rules, composes, cloud).

## Review results
ES/EN parity true, no page errors, 1440 pane area 0.55 and min font 16.7 px, 768/390 min font 12 px, no hscroll; only the known `clip station` finding. All hops print "From cargo To". `bun run lint:check` passes after `bun install --frozen-lockfile`.

## Untested
Real Safari and Firefox; reduced-motion hop sampled only by the tools; the light theme was reviewed through the review tool, not slide by slide by eye; only dark contact sheets saved.
