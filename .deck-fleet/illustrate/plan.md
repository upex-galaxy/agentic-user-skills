# Plan: illustrate deck (new deck, second wave)

Files: `skills/illustrate/how-it-works.{es,en}.html`. ES uses tuteo, no opening question or exclamation marks.
Chat window is neutral `Chat` (agentic-user-skills, LESSONS 17).

## Cover (§2.1)
- Explicit: `/illustrate <topic>` (Claude Code, OpenCode), `$illustrate` (Codex), `/skill:illustrate` (Pi). Fictional argument: "how a CI pipeline gates a release".
- Implicit: "Make me an HTML page to understand how a CI pipeline gates a release" (matches the description: "illustrate a topic", "HTML page to understand, teach, pitch or show an idea").
- `disable-model-invocation` is not set in SKILL.md frontmatter: Implicit enabled. Verified caller: none in this repo (to be checked by search); the line says other skills can also call it.

## Entry routes (slide 2)
Direct request ("illustrate this topic"); implicit ask for an HTML page to understand, teach, pitch or show; a gallery of looks (`gallery`); an isolated run handed by a main session (subagent or worker with a brief). Upstream artifacts: source notes, specs, transcripts. Redirects: `explain` (video), `mkd` (decisions), slides, single diagram.

## Folder tree (slide 3)
SKILL.md, references/ (teaching-guide, forms, kit, page-js, presets, lumen, scroll, audience, rules, verify, isolated-run), cli/ (index, build, finalize, gallery, forms), engine/ (runtime.js, kit/, looks/, hud), examples/, templates/scroll.html.

## Phases (4)
| # | Phase | Tools | Carried object |
|---|---|---|---|
| 1 | Frame: audience, language, facts | chat | brief (topic + reader + sources) |
| 2 | Form: guide, new | term | `guide` answer and `page.js` path |
| 3 | Write and build: page.js, build | edit, term | `page.js` with `check`, build warnings |
| 4 | Finalize and deliver | term (finalize receipt), web (page), chat | receipt `ok: true`, `index.html` path |

Checkpoint per phase, 3 questions each. Early exits: no Chrome (static checks plus references/verify.md), isolated run (three-line answer), word warnings (move into `more`).

## Coverage table (every topic gets a Detail topic)
| Source | Phase | Detail topic |
|---|---|---|
| SKILL.md principle + loop | all | Loop |
| teaching-guide.md | 1,3 | Teaching guide |
| audience.md | 1 | Audience |
| forms.md | 2 | Forms |
| presets.md, presets/concept.md | 2 | Presets and looks |
| lumen.md | 3 | Lumen |
| kit.md | 3 | Kit components |
| page-js.md | 3 | page.js contract |
| scroll.md | 3 | Scroll format |
| rules.md | 3 | Rules |
| verify.md, finalize | 4 | Verify and finalize |
| isolated-run.md | 1,4 | Isolated run |
| cli subcommands (new, guide, build, finalize, gallery) | 2-4 | Commands |
