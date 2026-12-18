# Feedback: diagnosing-bugs

## LESSON
- LESSON: A long skill name in the huge cover title overflowed. At 1440 the last glyph of the gradient span was clipped by the negative letter spacing; at 390 the title had about 5 px of margin. Detect: screenshot the cover at 390 and 1440 for a name over 14 characters. Fix: `font-size: min(6.4rem, 10.2vw)` and `h1 span { padding-right: .07em }`.
- LESSON: The Detail panel overflowed on phones when a phase had more than about 6 topics (`#reading` was 451 px wide in a 390 px dialog, content cut at the right). `#reader` is a grid with an auto column. Detect: at 390 open Detalle in a phase with many topics and compare `reading.clientWidth` with the dialog width. Fix: `#reader { grid-template-columns: minmax(0, 1fr) }`.
- LESSON: In the reduced-motion hop label the title bar wraps ("VS / Code", "EJEMPL / O") when the path is long. Fix: `.titlebar strong, .titlebar small { white-space: nowrap; flex: none }` and `.titlebar span { min-width: 0 }`.
- LESSON: The `diff` frame line numbers ("32 +") are clipped at 390 (review reports `clip  32 +`). Fix: `.diffbox .line > span { flex: none; white-space: nowrap; margin-right: .3rem }`.
- LESSON: The pilot tree indents the last node as a child of the one before (`evals.json` under `evals/`). A flat tree of siblings needs `.tree div:last-child { margin-left: 2.65rem }` plus a vertical connector on `nth-child(4)`.
- LESSON: A cover quiz or caption cannot hold `<code>`: quiz prompts are set with `textContent`, so markup shows literally. Keep prompts plain.

## CONFLICT
- CONFLICT: The old closing slide said "Este deck vive en ~/.agents/skills/diagnosing-bugs/how-it-works.es.html" (a machine path). Replaced with "Junto a SKILL.md, en la carpeta de la skill." (EN: "Next to SKILL.md, in the skill folder.") per LESSONS 16.
- CONFLICT: The old cover note said only that the model invokes the skill. Kept it and added the explicit forms (`/diagnosing-bugs` in Claude Code and OpenCode, `$diagnosing-bugs` in Codex, `/skill:diagnosing-bugs` in Pi) so the topic agrees with §2.1.
- CONFLICT: The old rule card "Redacta primero" and the rules for hypotheses did not mention the `Unattended` behavior of Phase 3. Added a second card to the Detail topic "3 a 5 hipótesis" taken from `SKILL.md` and marked it in the topic note.

## STANDARD
- STANDARD: The skill has six phases and the pilot map CSS and icons fit four stations. I grouped them (Loop = skill phases 1 and 2, Fix = 5 and 6) and put the skill phase numbers in each station subtitle. Say if the conductor prefers a six-station map.
- STANDARD: `agentic-user-skills` has no verified caller or next skill for this one. The invocation slide shows Person and Worker or subagent (both stated in `SKILL.md`); the report slide mentions `/blast-radius` as something the person asks separately, not as a chain.

## DOUBT
- DOUBT: The `/blast-radius` mention in the last scene is a suggestion of mine (it exists in the repo and answers "what could this fix break"), not a link stated in `SKILL.md`. Remove the third frame of the "Informe" scene if Ely prefers no cross-reference.
- DOUBT: The terminal outputs and file names are English code strings in both decks (as in the pilots); only captions and chat text are translated.

## Final audit round (conductor)
- LESSON: Slide 17 (diff) showed the pilot route `demo / tests / profile`, and edit status bars showed branch `qa`. The pilot now reads `x.route`, `x.label` and `x.branch` per slide; set them on each diff and edit slide and replace the defaults (`qa`, `QA`, `demo / tests / profile`, `staging / public`, `FROM items`) in the copied script. Grep: `DEMO|'qa'|QA<|demo / tests|staging / public|items`.
- Rebuilt from the updated pilot (LESSONS 18 to 39): shorter hop tokens (12 characters or fewer except `DEBUG-a4f2`), `--len: 16` on the cover title, header name and counter spans, and the pilot's own phone fixes replace my CSS patches. Kept only my flat folder tree CSS.
