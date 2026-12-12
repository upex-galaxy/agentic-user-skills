---
name: illustrate
description: "Self-contained didactic HTML page: scroll-and-keyboard-first screens, diagrams and motion built from data, active checks, and seven looks including Lumen, a holographic HUD with a guided tour. Use when the user says to illustrate a topic, or asks for an HTML page to understand, teach, pitch or show an idea. It builds HTML, not images or video (explain); not for slides, a single diagram, editable documents, or decisions that wait for an answer (mkd)."
license: MIT
compatibility: [claude-code, opencode, cursor, codex]
allowed-tools: Bash(bun:*)
complementary_categories: [meta-skill]
metadata:
  author: UPEX Galaxy
---

# illustrate: teach through motion, scroll and clarity

You write one `page.js`: screens of animated SVG, drawn mostly by kit components from data, plus a `check`. `bun <skill>/cli/index.ts` compiles it into one offline `index.html` (`file://`, no network; the `folio` look and the scroll format load Google Fonts). The engine owns scroll, keys, steps, map, themes and motion; you design how the idea is taught. `<skill>` is this skill's folder; `bun` is the only requirement.

## Principle: the illustration shapes the content

Before any code, reshape the source with [references/teaching-guide.md](references/teaching-guide.md): start from the learner's mission, pass the "con manzanas" test (one everyday analogy whose parts map 1 to 1), design each screen's visual change first and write the headline as its punchline, and include at least one `check`.

## "Illustrate this topic": use all of it

That bare ask means the full page, built without a questionnaire: run the loop and use every row the content can carry.

| Feature | Use when | Reference in `references/` |
|---|---|---|
| Forms and kit diagrams | parts, order, options, time, messages | [forms](references/forms.md), [kit](references/kit.md) |
| Motion: token, morph, focus, lit, queue, evaluate, travel, count | something moves or is checked | [kit](references/kit.md) |
| `controls`, `data-open`, `more`, `data-jump` | the reader tries a case, digs in or goes back | [page-js](references/page-js.md) |
| `check`, `bot` | every page | [teaching-guide](references/teaching-guide.md) |
| `gallery <dir> --out <out>` | every preset or style at once; `finalize` first, it only builds | [presets](references/presets.md) |
| `--format scroll` | a long read | [scroll](references/scroll.md) |

**Look:** the one named. A wow demo, "Lumen", hologram, HUD, "Jarvis" or "show me how it flows" is [Lumen](references/lumen.md). Else the audience picks ([audience](references/audience.md)).

## Loop

1. **Audience.** Ask who reads the page (myself, a team, someone else), unless the brief names them: [references/audience.md](references/audience.md). With nobody to ask, assume someone else.
2. **Language.** The user's language, else their message's.
3. **Facts.** Read primary sources. Every number and name comes from a source or is marked invented in `source`.
4. **Form.** `guide "<topic>"` returns a form, structure and components; confirm it with [references/forms.md](references/forms.md). Looks and structures: [references/presets.md](references/presets.md).
5. **Write.** `new <slug> --form <form> --audience <me|team|other>` prints the path to `page.js`; replace its texts. Diagrams and motion come from `illustrate/kit`: [references/kit.md](references/kit.md). The contract and free SVG: [references/page-js.md](references/page-js.md). Without a form, `new <slug> --preset <preset> --look <look>`.
6. **Build.** `build <dir>` prints the path to `index.html`; `--look <name>` switches the look. Fix every error; for word warnings, move detail into `more` or `panels`.
7. **Finalize.** `finalize <dir>` builds, checks, opens every screen in headless Chrome (wide and narrow, light and dark, with screenshots) and prints one JSON receipt. Done when `ok` is true; repair each error finding by its `fix`, two passes at most. No Chrome: it says so and runs the static checks; then check by hand with [references/verify.md](references/verify.md).
8. **Deliver** the absolute path of `index.html` and what was not verified.

To keep the main session light, hand the whole loop to a subagent or a worker with a brief: [references/isolated-run.md](references/isolated-run.md).

Rules every page follows (words per screen, `bot`, motion, links, footprint): [references/rules.md](references/rules.md).

Long-read example: [examples/scroll.harness.html](examples/scroll.harness.html).
