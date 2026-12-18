# Brief: session-handoff-close

- Repository: agentic-user-skills. Branch: `docs/deck-session-handoff-close`.
- Skill source: `skills/session-handoff-close/` (SKILL.md has 118 lines).
- Deck files: `skills/session-handoff-close/how-it-works.{es,en}.html`.
- **Kind: new deck (second wave).** This skill has no deck yet: build the reference from the skill sources (SKILL.md, references, scripts, evals) and put the reference depth in Detalle/Details topics written from those sources. LESSONS.md holds everything the first wave learned: read all of it before you start.
- This repo's README asks the Spanish deck to use **tuteo** (tú) and no opening ¿ or ¡. Follow it here (the pilots use voseo; this repo does not). The deck lives next to SKILL.md and installs with the skill. A README update about deck length runs in another unit: ignore the old 5 to 8 slides wording.
- Checks to run (step 7): `bun run lint:check` (if bun fails behind the proxy, skip it and say so). Never an E2E suite.
- Evidence and feedback go to `.deck-fleet/session-handoff-close/` on this branch (the conductor removes the folder before merge).
