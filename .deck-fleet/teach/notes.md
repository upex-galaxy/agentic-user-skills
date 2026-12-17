# notes · teach

## Files changed
- `skills/teach/how-it-works.es.html`, `skills/teach/how-it-works.en.html` (rebuilt on the test-automation pilot player; offline, no external requests, the old Google Fonts `@import` is gone).
- `.deck-fleet/teach/` (plan, log, notes, feedback, delivery, six grids).

## Shape
23 slides: cover, invocation (person / agent with no person), folder tree (5 reveals, `*-FORMAT.md` file list), four phases (map, 3 tool slides, checkpoint of 3 questions each).

| Phase | Tools | Carried object |
|---|---|---|
| 1 Fundar | Chat, editor (MISSION, RESOURCES, NOTES), editor (no learner) | `MISSION.md`, `NOTES.md` |
| 2 Elegir | Terminal, Chat, Browser | `LR-0002`, `JOIN docs` |
| 3 Enseñar | Editor (assets, lesson), Browser (lesson, quiz), Chat | `0001-inner-join`, `Lección 0001`, `ON vs WHERE` |
| 4 Fijar | Editor (reference, glossary, record), Chat (mission change), Chat (close) | `LR-0003`, `MISSION.md` |

Cover: Explicit by host (Claude Code `/teach SQL joins`, Codex `$teach`, OpenCode `/teach`, Pi `/skill:teach`). Implicit is a disabled button with the reason shown under the typed text (`disable-model-invocation: true`; `agents/openai.yaml` says `allow_implicit_invocation: false`).

## Coverage
Production deck (8 slides) fully accounted for in 9 Detail topics (see plan.md table). `cover.cjs` against the old decks: 2 items not in the new topics in each language, both on purpose: the cover eyebrow "agentic-user-skills · …" (the header already carries the name) and the machine path line (CONFLICT in feedback.md). One topic is new: a "Cómo se invoca / How it is invoked" card in doc2.

## Checks
- review.cjs: parity true (23/23, kinds, phases), no page errors, 1440 area 0.55 and font 16.7 px, 768/390 font 12 px, no hscroll; only the known `clip station`.
- hop.cjs: every adjacent tool change prints "From cargo To"; tokens at 390/768 never truncated and move 71 to 171 px between 0.9 s and 2.0 s.
- Cover: every logo clicked in ES and EN, typed text correct (`/`, `$`, `/`, `/skill:`); Implicit is disabled and a click does nothing.
- Detail: every topic of every phase opens in both languages (no empty panel). Checked light and dark at 1440, 768, 390.
- `bun run lint:check` passes (after `bun install --frozen-lockfile`).

## Not tested
Real devices, browsers other than Chromium, screen readers, the repository's E2E or Playwright suites (never run, by rule).
