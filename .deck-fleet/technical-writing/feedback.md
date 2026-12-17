# Feedback

LESSON: The `diff` frame's line-number gutter (`.line > span`, 2 rem, 1.3 rem on phones) is narrower than "32 −", so the minus sign touches the code and `review.cjs` reports `clip  32 −` at every width. Detect: `clip` findings with a number and a sign. Fix: `.diffbox .line > span { flex: none; min-width: 3.4em }`.
LESSON: The `diff` frame hardcodes `route = 'demo / tests / profile'` and a `QA` author tag on the comment. Replace both with values that fit the skill (`demo / docs`, `Docs`).
LESSON: In reduced-motion mode the hop path ("Terminal → GitHub · docs/budget") lands in the `.titlebar span` and pushed the app name `GitHub` and the `ready` chip into letter-by-letter wraps at 390. Lesson 18 already covers the title bar; `.chip { white-space: nowrap }` is also needed for short status chips next to a long label.
LESSON: A chat slide whose last frame is an early exit (out of scope) followed by an edit slide reads as if the exit continued. Order chat frames so the exit comes in the middle and the main route frame is last.

STANDARD: The standard has no frame for a skill that only produces text. Solved with the existing `chat`, `edit` (README.md and a budget.md), `diff` (before and after a sentence), `term` (count command, commit), `gh` (PR description) frames and the skill's own worked example (budget.mjs) as the fictional case. No new frame.
STANDARD: This skill has no `references/` folder, so the folder slide lists SKILL.md, LICENSE, agents/ (with a Ver archivos / View files button showing `openai.yaml`) and the deck pair.

CONFLICT: The production Close topic says "Este deck vive en ~/.agents/skills/technical-writing/how-it-works.es.html" (and the EN twin). It is a machine path (lesson 16). Replaced with "Este deck vive junto al SKILL.md de la skill." / "This deck lives next to the SKILL.md of the skill."
CONFLICT: The production cover says only "Invocación: la invoca el modelo cuando escribes o revisas docs". Per §2.1 the Details Cover topic now also lists the four explicit forms (`/technical-writing`, `$technical-writing`, `/skill:technical-writing`) before the implicit sentence. No production wording was removed.
CONFLICT: Production section headers carried slide counters ("1 de 6", "2 de 6", ...). Dropped from the kickers because the Details topics have their own counter.

DOUBT: No other skill in this repo calls technical-writing (searched README, AGENTS, plugin.json, skills.sh.json, all skills). The cover therefore names no caller, and the origin slide says so. If a boilerplate installer or another repo does call it, add that caller to the implicit line.
DOUBT: The worked example (budget.mjs) is the skill's own and fictional. The README.md, budget.md, the PR number 7 and the commit hash are invented and labelled "Ejemplo/Example" by the frame.
