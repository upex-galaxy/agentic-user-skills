## LESSON
- LESSON: A card/route grid hardcoded for 4 phases (`.route` with `repeat(4, 1fr)`) leaves a 3-phase deck left-aligned. Detect: open a map at 1440 and see empty space on the right. Fix: set the column count to the phase count and center with `margin-inline: auto`.
- LESSON: Slash names break at the hyphen in captions (`/grill-` then `me`). Detect: read map and invocation captions at 1440 and 390. Fix: wrap the name in `<span class="nb">` with `white-space: nowrap`.
- LESSON: The pilot's folder tree indents its last node as a child. With a 4 or 5 node tree, order the nodes so the indented one is a real child (here `agents/` then `openai.yaml`).
- LESSON: A skill that is explicit-only needs the Implicit button `disabled` plus the reason visible all the time (reuse `#via`), and `.mode button:disabled` styling; set `implicit.sentence` empty so the code path is never used.
- LESSON: The pilot editor status bar shows a hardcoded branch `qa`. Replace it in non-QA repos.

## CONFLICT
- CONFLICT: Production Portada and Cuándo said "Escribes /grill-me" and "la inicias tú con /grill-me". Codex uses `$grill-me` (standard 2.1), so I added "(en Codex, $grill-me)" in both topics (ES and EN).
- CONFLICT: Production Cierre said "Este deck vive en ~/.agents/skills/grill-me/how-it-works.es.html" (machine path, lesson 16). Replaced with "junto a SKILL.md" / "next to SKILL.md".
- CONFLICT: Production Cierre did not cover grilling's "With nobody at the keyboard" section (added to grilling later). Added it as a new Detail topic, and made the Cierre topic mention `/grill-with-docs` and that `grilling` is not manual.
- CONFLICT: Production Cuándo said the model does not trigger the skill. Kept. Added in the narrative that a loose sentence can trigger `grilling`, which has no disable flag.

## STANDARD
- STANDARD: The invocation slide has two sources by design. For a manual-only skill the second source is the blocked route (Model, dashed red) instead of a second caller.
- STANDARD: For an alias skill the method lives in another skill, so the phases follow the callee's procedure (rounds, close) while phase 1 shows the alias hop (SKILL.md to the Skill tool).

## DOUBT
- DOUBT: "Sin nadie al teclado" belongs to `grilling`, and `grill-me` is manual (always a person). I show it in phase 3 as grilling's branch when run by a worker or routine. Confirm you want it in this deck.
- DOUBT: The README still says "5 to 8 slides"; the brief says another unit updates it.
