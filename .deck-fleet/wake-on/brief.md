# Brief: wake-on

- Repository: agentic-user-skills. Branch: `docs/deck-wake-on`.
- Skill source: `skills/wake-on/` (SKILL.md has 155 lines).
- Deck files: `skills/wake-on/how-it-works.{es,en}.html`.
- **Kind: toggle update.** This deck was already rebuilt and approved in the first batch (see the earlier commits on this branch). Change only what is needed: the cover gets the Explicit / Implicit toggle of standard §2.1, copied from the pilots in /tmp/kit; the explicit prompts follow §2.1 (Codex `$`, Pi `/skill:`, every other host `/`); any Detail invocation note agrees with §2.1; and every lesson in LESSONS.md that applies. Keep everything else as it is. Skip steps 1-2 except reading the cover and the SKILL.md frontmatter.
- This repo's README asks the Spanish deck to use **tuteo** (tú) and no opening ¿ or ¡. Follow it here (the pilots use voseo; this repo does not). The deck lives next to SKILL.md and installs with the skill. A README update about deck length runs in another unit: ignore the old 5 to 8 slides wording.
- Checks to run (step 7): `bun run lint:check` (if bun fails behind the proxy, skip it and say so). Never an E2E suite.
- Evidence and feedback go to `.deck-fleet/wake-on/` on this branch (the conductor removes the folder before merge).
