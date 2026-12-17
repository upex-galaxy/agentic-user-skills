LESSON: In chat replies, `<b>` renders as a block (the player styles it as the agent header), so a bold word in the middle of a sentence splits the line. Detect: a reply with `<b>` shows one word per line. Fix: use plain text and emoji, no `<b>`.
LESSON: An edit frame with more than about 7 lines overflows the window at 1440x900. Detect: the last line is cut by the caption. Fix: show 3 to 5 line windows per frame instead of a growing file.
LESSON: A tree entry longer than about 12 characters plus the "Ver archivos" button wraps at 390. Fix: keep the label to two words.
STANDARD: The standard has no case for an Implicit toggle that is disabled. Solved with `aria-disabled="true"` (stays focusable, dashed and dimmed) plus the reason always visible under the typed prompt and in the button `title`.
STANDARD: This skill has no upstream artifact and no caller; the "entry routes" slide shows a person and a worker or routine a person told to run it, and says no other skill calls it (verified by search of the repository).
CONFLICT: Production cover said the skill starts "con /grill-with-docs"; the Detail topic now also gives `$grill-with-docs` for Codex and `/skill:grill-with-docs` for Pi, per standard 2.1.
CONFLICT: Production last slide said the deck lives at `~/.agents/skills/grill-with-docs/how-it-works.es.html` (a machine path, lesson 16); replaced with "next to SKILL.md" in both languages.
DOUBT: The brief says the repo README wants tuteo and no opening ? or !; the ES deck follows it. The README still says "5 to 8 slides" (another unit updates it); this deck has 23.
