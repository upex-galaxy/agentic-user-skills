# Feedback: humanizer

## LESSON
LESSON: The pilot CSS does not carry lessons 1, 3, 18 and 20 yet (`.wire span` has `max-width: 80%` and `overflow-wrap: anywhere`, no `#sample` ellipsis, no title-bar `nowrap`). Detect: read `.wire span` and `#sample` in the pilot; fix: append one `<style>` block before `</head>` with the rules from LESSONS.md.
LESSON: At 390 the `diff` frame clips the gutter (`32 −`, `34 +`) because `.line > span` has `min-width: 1.3rem`. Detect: `review.cjs` prints `clip  32 −` at 390. Fix: `.diffbox .line > span { min-width: 2.4rem }` inside `@media (max-width: 720px)`.
LESSON: The `tree` CSS draws the vertical connector only for children 2 and 3. A folder with four top-level entries needs `.tree div:nth-child(4):after` in the same rule, or the connector breaks. Detect: look at the tree slide after the last reveal. The last `div` is always the nested one.
LESSON: The `diff` frame hardcodes the route `demo / tests / profile`, the comment label `QA`, and the `edit` status bar hardcodes the branch `qa`. Replace them (`docs / <file>`, an agent label, `main`) in skills that are not QA.
LESSON: Applying the generator twice is safe only if every substitution asserts that it matched (`re.subn` plus `assert n >= 1`): a pilot edit upstream would otherwise leave pilot text in the deck silently.

## CONFLICT
CONFLICT: The production last slide listed the deck path `~/.agents/skills/humanizer/how-it-works.es.html` (a machine path, lesson 16). Replaced in the Detail topic by "Está junto a SKILL.md, en how-it-works.es.html" (EN: "It sits next to SKILL.md, as how-it-works.en.html").
CONFLICT: The production cover had no invocation forms. The Detail topic "Portada y fuente" gains one line with the explicit forms of §2.1 (`/humanizer`, `$humanizer`, `/skill:humanizer`) and a note that implicit invocation uses the description. No production sentence was removed.

## STANDARD
STANDARD: A skill with no `references/` folder has nothing for the "Ver archivos" dialog. I removed the button, the `files` dialog and their handlers, and the tree shows the real files (SKILL.md, LICENSE, deck, agents/openai.yaml).
STANDARD: Phase 2 and phase 3 have one Detail topic each (the production deck has six slides and the skill has no reference files). The topic selector shows `1/1`. Splitting the production text further would have meant inventing topics.
STANDARD: The skill has no terminal, ticket or browser step, so the tool frames are `chat` and `edit`/`diff` on one fictional draft (`launch-note.md`). Callers are shown in `chat` frames. Claims about `content-brief` file mode, `technical-writing`, `show-me-your-work`, `explain` and `rsi-polisher` come from those skills' own files, not from humanizer's SKILL.md.

## DOUBT
DOUBT: The repository README still says decks are 5 to 8 slides. This deck has 15 (the brief says to ignore it, another unit updates it).
DOUBT: The example draft uses English text in both decks (the rules and their examples are English). Ely may prefer a Spanish draft in the ES deck; it needs a new draft with the same rule ids, and the owner rule on opening marks means no `¿` in the example.
