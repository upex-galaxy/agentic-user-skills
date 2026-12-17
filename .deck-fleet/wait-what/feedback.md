# Feedback · wait-what

## LESSON
- LESSON: the pilot's `edit` frame colors a markdown or YAML line with the code highlighter, so an apostrophe in `don't` / `you've` opens a fake string. Detect it: show SKILL.md lines that contain `'`. Fix: in the `edit` case use `escapeText(line)` when the file name ends in `.md` or `.yaml`, and `highlight(line)` otherwise.
- LESSON: the pilot's `edit` status bar hardcodes the branch `qa`. In agentic-user-skills use `main` (or another neutral branch). Detect: grep the deck for `⑂　qa`.
- LESSON: the pilot has no `.wire span` nowrap guard (lesson 1 asks for it). Add `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` with `max-width` 46%, 56% (960 px), 64% (720 px) to the deck CSS; check with `mid.cjs` at 390.
- LESSON: at 390 the reduced-motion hop label ("Terminal → VS Code · GLOSSARY.md") wrapped to two lines in the title bar. The lesson 18 CSS does not set `white-space: nowrap` on `.titlebar span`; add it inside the 720 px media query.
- LESSON: a skill with a disabled Implicit toggle must keep `#via` visible in every state, or the reason disappears. The pilot sets `$('via').hidden = !mode`; set it to `false` and put the reason in `implicit.via`.

## CONFLICT
- CONFLICT: the production Cierre card says the deck "vive en `~/.agents/skills/wait-what/how-it-works.es.html`" (a machine path, lesson 16). Replaced with "vive junto a SKILL.md, en la carpeta de la skill, como `how-it-works.es.html`" (EN: "lives next to SKILL.md, in the skill folder, as `how-it-works.en.html`").
- CONFLICT: none else. The production claim "La skill no carga otras skills" matches the skill (one paragraph, no calls).

## STANDARD
- STANDARD: the pilot tree has one deeper last row; a skill with only five entries uses root, SKILL.md, LICENSE, agents/, openai.yaml. The two decks are named in the last caption instead of adding a sixth row, so the tree CSS (second and third rows continue the guide line) still fits.
- STANDARD: the invocation slide has three reveals (person, previous message as input, no other trigger). Step 2 relies on the default CSS (both sources dim, fork lines hidden) plus a dimmed `/wait-what` label, so it reads as "no other route".
- STANDARD: the example agent replies are in English on purpose (the skill asks for ASD-STE100); the Spanish deck says so in the caption of the re-pitch slide. The "previous message" that did not land is in the deck language.

## DOUBT
- DOUBT: the README still says decks are "5 to 8 slides"; this deck has 20 (the brief says another unit updates it).
- DOUBT: the claim "no other skill calls it" is true for this repo today (search of README, AGENTS, plugin.json, skills.sh.json and all `skills/*/SKILL.md`); it needs a re-check if a sibling repo starts to call `/wait-what`.
