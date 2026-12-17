LESSON: Building both decks from one data file (a tuple per text, plain strings for shared commands) kept ES and EN identical in order, phase ids, reveal counts and correct answers; `review.cjs` parity came out true on the first run. Detect: parity line of `sum.py`.
LESSON: `sum.py` crashes with IndexError when a finding is a single word such as `hscroll`; read `/tmp/review.json` directly in that case.
LESSON: Edit frames target the line number given as last field: a trailing blank line in the row highlights an empty line. Check the highlighted line in every `edit` frame.
LESSON: In `edit` frames `meta[1]` is both the explorer folder and, when equal to the file name, a duplicated breadcrumb; use a real folder name.
CONFLICT: The old Requisitos slide ended with the path of a machine location for the deck (`~/.agents/skills/content-teardown/how-it-works.es.html`). Replaced by "next to SKILL.md, in the skill folder" (lesson 16).
CONFLICT: The old cover said "Invocación: el modelo la activa sola" with no explicit forms; kept as is and added the explicit forms per host from §2.1 in the same topic.
STANDARD: The skill has no verified caller in the repository, so the implicit line says no other skill calls it by name; the origin slide shows Person and Links (an upstream input) instead of Person and Coordinator.
STANDARD: A `web` frame needed its host and window label from `meta[0]` instead of the pilot's hardcoded `app.example.test` and `Demo`.
DOUBT: The old deck (6 slides) has no mention of the 2026-11-15 verification list or the untested TikTok/X/LinkedIn; added to the Running it topic from SKILL.md. Ely may prefer it out of the deck.
