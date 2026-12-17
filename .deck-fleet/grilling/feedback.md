# Feedback: grilling

LESSON: In the pilots `.reply b` is `display:block`. Bold words inside a chat reply (`<b>Q1</b> - <b>Cola</b>`) each land on their own line. Detect: a chat screenshot with one word per line. Fix: use `<strong>` for inline emphasis in chat replies.
LESSON: The folder tree CSS draws vertical connectors only for siblings 2 and 3. A tree with more than three siblings loses the line on the extra ones. Fix: add `.tree div:nth-child(4):after` (and so on) to the connector selector. Detect: a gap in the left line at the 4th item.
LESSON: Dropping the pilot's `files` dialog (skills without a long directory) also needs the `$('browse')` handler and the line in `go` that focuses Next when `document.activeElement === $('browse')` removed; otherwise opening slide 3 throws. Detect: `review.cjs` reports `go` problems or a `pageerror`.
LESSON: When a generator replaces text with Python slicing instead of `re.sub`, a `\1` back-reference stays literal and breaks the whole script (`Invalid or unexpected token`, then `slides is not defined` in `review.cjs`). Check `node --check` on the extracted script first.
LESSON: The pilot's `edit` frame hardcodes the branch `qa` in the status bar. Replace it (`main`) in repos that are not QA.

CONFLICT: The production closing slide shows `~/.agents/skills/grilling/how-it-works.es.html` (a machine path). Replaced in the Detail topic "Qué produce y fuente" with "next to SKILL.md, installs with the skill" (lesson 16). The rest of the production text is copied as is, only regrouped into nine topics.

STANDARD: No pilot frame shows a decision tree. Added a `tree` frame (same window as `edit`, titled `Chat`, no explorer) so chat and tree share the app name and never hop. Line markers use text (`frontera`, `espera D1`, `resuelta`) so state does not depend on color. Also extended the `term` prompt-arrow regex with `rg |cat |sed `.
STANDARD: The skill has no `references/` folder, so the files dialog and the "Ver archivos" button were removed; the folder slide has five reveals (SKILL.md, LICENSE, how-it-works.*.html, agents/, openai.yaml).
STANDARD: The skill's "no one at the keyboard" mode is shown in an editor frame (`run-notes.md`, labelled Ejemplo). The skill names no file, only "the run's notes or report", so the file name is an illustration.

DOUBT: The fictional owner answer in the example ("Seguridad") is invented to show a corrected recommendation; change it if you prefer an all-accepted example.
DOUBT: The README still says decks are 5 to 8 slides; this one has 20 (the brief says to ignore that line).
DOUBT: The cover says "Invocada por el modelo" via the production chip, while the Implicit line names `/grill-me` and `/grill-with-docs` as callers. Both are verified in their `SKILL.md` (they call the Skill tool with "grilling"), but note they are manual-only themselves.
