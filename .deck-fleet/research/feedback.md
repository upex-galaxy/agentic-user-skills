LESSON: At 390 the web frame's title-bar route (`app.example.test/docs/limits`) wrapped letter by letter even with the lesson 18 CSS, because `overflow-wrap: anywhere` is inherited. Detect: screenshot a web slide at 390. Fix: add `white-space: nowrap; overflow-wrap: normal` to `.titlebar span` at max-width 720px.
CONFLICT: The production Salida slide said "Este deck vive en ~/.agents/skills/research/how-it-works.es.html" (a machine path). Replaced with "Este deck vive junto a SKILL.md, en la carpeta de la skill" (lesson 16).
CONFLICT: The production Salida slide held two cards (where it saves, related). Split into two Detail topics so each sits in its phase; text kept as is.
STANDARD: A skill with no known caller: the Implicit line says no other skill calls it today, instead of naming one.
STANDARD: Dead frame code for kinds this deck does not use (jira, board, gh, ...) stays in the player copied from the pilot.
DOUBT: The Detail topic "Cómo invocarla" is new (the production deck had none); it is derived from SKILL.md and §2.1.
LESSON: Lessons 36 and 30 reapplied: cargo labels of 12 characters or fewer; set `branch` on edit slides so the status bar does not say `qa`.
