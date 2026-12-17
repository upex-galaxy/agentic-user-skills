# Feedback: playwright-profiles

## LESSON

- LESSON: The header counter and the skill name shared one text node, so the name could not truncate without hiding the counter. Detect: at 390 the gap between `NN / 27` and `Detalle` is under 8 px. Fix: render `#sample` as two spans (`.nm` with `overflow:hidden; text-overflow:ellipsis; min-width:0`, `.ct` with `flex:none`) and set `.tools{flex:none}`. (Lesson 20 says the same in other words.)
- LESSON: An agent reply that starts with a first-person preterite such as "Abrí" reads as voseo to a grep and to readers. Detect: grep the ES narrative for `\b(abrí|cerrá|leé)\b`. Fix: rephrase to a perfect tense ("He abierto").
- LESSON: A terminal output that contains the number `403` or the word `headed` is painted red by a broad `warn` regex. Detect: a JSON note shows in red. Fix: anchor the `warn` regex on the real failure text (`Just a moment`), never on a status number that also appears in sample data.

## CONFLICT

- None. The production text matched the current SKILL.md. The old deck had no invocation note, so doc2 was added per §2.1 (no host named in prose).

## STANDARD

- STANDARD: This skill has no scripts and a two-file folder, so the folder slide shows `SKILL.md`, `LICENSE` and the two deck files (one node each, four reveals). The pilot tree CSS needed no change.
- STANDARD: Nothing in the skill runs inside a repo UI, so the new frame is a plain `web` page (title, text, one network row) for the two browser moments (anti-bot page, role check). It carries no app chrome the skill does not use.
- STANDARD: The `shop-tests` working-directory label in terminal title bars is a fictional repo name; the skill names no real one.

## DOUBT

- DOUBT: Slide 2 names `/claude-cloud`, `/codex-cloud` and `/antigravity-cloud` as callers. `claude-cloud/references/configure-environment.md` loads the skill explicitly; the two others only recommend it in their setup text. Ely may prefer to list only `/claude-cloud` as a verified caller.
- DOUBT: The Implicit cover sentence ("mantén el login entre ejecuciones de playwright-cli") is written to match the skill description; no eval confirms it triggers the skill.
