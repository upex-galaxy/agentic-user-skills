# Notes: antigravity-cloud deck

Files: `skills/antigravity-cloud/how-it-works.es.html`, `how-it-works.en.html` (new). Built from the test-automation pilot (kit head e1a6302) by one ES/EN data generator; 24 slides, 4 phases, 4 checkpoints (3 questions each), 9 Detail topics.

Pilot code changes: jira frame takes `app`, `route`, `side`, `sel`; edit frame takes `app` and branch default `main`; term prompt arrow also for `agy` and `sed`; status chip `\b200\b` plus Ready/Listo; tree last row no longer indented as a child; files dialog and Browse button removed (the skill has no references/). Unused pilot frame kinds still carry QA strings (dead code, never rendered).

Coverage: every SKILL.md section maps to a phase and Detail topic (see plan.md table). Source figures are shown as measured; example values (weekly 41 %, -2/-2) are labelled Ejemplo.

Checks: review.cjs parity true, no errors, 1440 area 0.55 font 16.7, no hscroll; `bun run lint:check` passes. Cover clicks verified for all hosts and Explicit/Implicit in ES and EN at 390.
Untested: real offline browsers other than Chromium; Linux/Windows clipboard commands (as the skill says); reduced-motion off captures only via mid.cjs on five hops.
