# Brief: grill-with-docs

- Repository: agentic-user-skills. Branch: `docs/deck-grill-with-docs`.
- Skill source: `skills/grill-with-docs/` (SKILL.md has 14 lines).
- Deck files: `skills/grill-with-docs/how-it-works.{es,en}.html`.
- **Kind: rebuild.** The current deck is the production reference: its text goes into Detalle/Details topics as is (runbook, What you produce). Build the narrative on the pilot player per the standard.
- The SKILL.md sets `disable-model-invocation: true`: the Implicit state of the cover toggle is shown disabled with its reason (standard §2.1).
- This repo's README asks the Spanish deck to use **tuteo** (tú) and no opening ¿ or ¡. Follow it here (the pilots use voseo; this repo does not). The deck lives next to SKILL.md and installs with the skill. A README update about deck length runs in another unit: ignore the old 5 to 8 slides wording.
- Checks to run (step 7): `bun run lint:check` (if bun fails behind the proxy, skip it and say so). Never an E2E suite.
- Evidence and feedback go to `.deck-fleet/grill-with-docs/` on this branch (the conductor removes the folder before merge).
