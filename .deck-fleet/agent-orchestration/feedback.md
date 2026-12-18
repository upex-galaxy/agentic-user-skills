LESSON: In reduced-motion on a phone, the static hop label ("Claude Code → Terminal · cargo") goes into `.titlebar span` and made the app name wrap letter by letter ("Termin/al", "EJEMPL/O"). Detect: grid at 390 with reducedMotion. Fix: `.titlebar strong, .titlebar small {flex:none; white-space:nowrap}` and `.titlebar span {min-width:0; overflow-wrap:anywhere}`.
LESSON: A long skill name breaks the cover title at the pilot's `min(6.4rem,12vw)` (nowrap). For a 20-character name use `min(6.4rem,8.4vw)`; keeps 6.4rem at 1440. Also give `#sample` `overflow:hidden; text-overflow:ellipsis; min-width:0`.
LESSON: The pilot tree CSS assumes a nested last item (`:last-child` indented, `:nth-child(4):after`). For a flat list override both.
CONFLICT: Production "Cierre" said the deck lives at `~/.agents/skills/agent-orchestration/how-it-works.es.html` (a machine path). Replaced with "next to SKILL.md, inside the skill folder". No other text changed; slide counters ("1 de 6") were dropped.
STANDARD: Skill with no tool UI of its own (a CLI inside a terminal): used Terminal, Claude Code and VS Code frames only; the cargo label is the carried id (`msg_31`, `demo-7`).
DOUBT: The implicit caller is a pointer, not a call: `/claude-cloud` names agent-orchestration for supervised fleets. Verified in its SKILL.md, line 147.
DOUBT: README still says 5 to 8 slides; another unit handles it.
LESSON: Applied audit lessons 15, 18, 19, 20, 21, 34, 35, 36, 37 and 39 in a second round; gap between counter and Detalle measured 13 px at 390.
