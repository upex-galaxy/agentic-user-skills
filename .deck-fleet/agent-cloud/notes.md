# notes: agent-cloud deck

## Files changed
- `skills/agent-cloud/how-it-works.es.html` (new)
- `skills/agent-cloud/how-it-works.en.html` (new)
- `.deck-fleet/agent-cloud/*` (plan, log, evidence; the conductor removes it before merge)

## How it was built
Generated from the approved `claude-cloud` deck of this repo (neutral Chat, tuteo, lessons 1-39 already applied) with one ES/EN data file and asserted substitutions. 20 slides, 4 phases (Comparar, Elegir, Proteger, Derivar), a checkpoint of three questions per phase, 7 Detail topics. New frame `compare` (SKILL.md table, one row per Next, the cloud the row is about highlighted); the `cloud` frame takes an `app` name (GitHub); `✓` paints a chip green; `claude `, `agy `, `codex ` mark a terminal prompt.

## Coverage (SKILL.md → deck)
- Intro, table (9 rows) → phase 1 compare frames (launch, model, cost) and Detail 3 (full table, 8 rows + skill row).
- Pick rules 1-3 → phase 2 term and chat frames, Detail 4; rule 4 (two clouds agree) → phase 4, Detail 4 and 6.
- Always for all three → phase 3 (GitHub authorization, readable keys, heavy outputs), Detail 5.
- Not verified, figures of 2026-12-07 → phase 4 "Límites", Detail 7.
- Frontmatter (use when, not for, Spanish triggers) → cover, invocation slide, Detail 2. Callers verified in the repo: `codex-cloud` and `antigravity-cloud` name `agent-cloud` in their "Not for" lines; `claude-cloud` does not.
- Internet, variables and setup rows of the table appear only in Detail 3 (no tool scene shows them); the narrative stays on the decision.

## Untested
- Real Safari and Firefox (Chromium only); a phone device (390x844 emulated).
- Same-app hops (Chat to Chat in phase 4) have no token travel by design.
