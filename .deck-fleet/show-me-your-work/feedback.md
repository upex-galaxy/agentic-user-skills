# Feedback: show-me-your-work

CONFLICT: Production Cierre slide said "Este deck vive en ~/.agents/skills/show-me-your-work/how-it-works.es.html" (a machine path). Replaced in the Detail topic with "Este deck vive junto a SKILL.md." (EN: "This deck lives next to SKILL.md."), per lesson 16.

CONFLICT: None else. Production said "Invocación: la invoca el modelo en trabajo autónomo o de varias fases"; it agrees with the skill (no `disable-model-invocation`), so Implicit stays enabled. The Detail "Portada" topic keeps that line.

STANDARD: A skill whose subject is a file (a TSV) has no natural window for the file in the pilot frames. Used the `edit` frame with one row split into one line per column, and said in the caption that the real file keeps each row on one line.

STANDARD: The pilot cover builds the folder tree with a "Ver archivos" dialog. This skill has one file under `references/`, so the dialog was dropped (button, dialog and handlers).

LESSON: The pilot's tree slide reveals one node per Next starting at node 1, so a tree of N nodes needs N-1 captions; a caption count that does not match shows "undefined" in the last step. Detect by stepping every reveal; fix by matching `words.length` to nodes minus the root.

LESSON: Long skill names push the phone header counter into the Detalle button (gap 0 at 390 for an 18-character name even with ellipsis, because the middle grid column is `auto`). Fix: at max-width 430 px set `header:has(#details:not([hidden])) #sample { font-size: 10px; letter-spacing: -0.02em }`; measure the gap with getBoundingClientRect of `#sample` and `#details`.

LESSON: Generating both decks from one data file (a script with ES and EN side by side, emitted with `json.dumps`) removes the parity and quote-escaping errors from lessons 12 and 25 and keeps reveal counts equal by construction.

DOUBT: The cover's explicit prompt uses `migrate-widgets` as a free-text task argument; the skill defines no arguments. Ely may prefer a bare `/show-me-your-work`.

DOUBT: `agents/openai.yaml` is described as catalog metadata (display name and short description) because that is all the file contains; the host that reads it was not verified.
