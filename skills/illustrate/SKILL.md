---
name: illustrate
description: "Self-contained didactic HTML page: screens with large interactive drawings, a map and detail behind a read-more panel. Use when the user asks for an HTML page to understand an idea. It builds HTML, not images or video (explain); not for slides, a single diagram, editable documents, or decisions that wait for an answer (mkd)."
license: MIT
compatibility: [claude-code, opencode, cursor, codex]
allowed-tools: Bash(bun:*)
complementary_categories: [meta-skill]
metadata:
  author: UPEX Galaxy
---

# illustrate: a didactic HTML page from a page file

You write one `page.js`: an array of screens and their drawings. The bundled CLI joins it with the engine into one `index.html` that opens from disk and makes no requests. The engine gives screens, steps, the read-more panel, the map, light and dark themes, and keyboard and touch navigation; the metaphor and the drawings are yours.

## Preset: pick it by what the reader must do

| Preset | The reader must | Status | Open |
|---|---|---|---|
| `concept` | grasp one idea | ready | [references/presets/concept.md](references/presets/concept.md) |
| `system` | understand a system | not built yet | |
| `procedure` | follow a procedure | not built yet | |

For a reader the ready preset does not serve, say so and offer what fits (a document, a diagram skill, `explain`).

## Loop

`<skill>` is this skill's folder. `bun` is the only requirement.

1. **Language.** The one the user asks for; else the language of their message; for a page that documents a repo for its readers, the repo's. One language in every visible string. `es` and `en` are built. Spanish closes questions and exclamations only.
2. **Facts.** Read the sources. Every number and name on the page comes from one of them or is invented and declared so in `source`.
3. **Metaphor.** One concrete thing and one character that appears on every screen. Done when each screen can be told as something happening to that character.
4. **Write.** `bun <skill>/cli/index.ts new <slug>` prints the path of a `page.js` that starts as a worked example. Replace it whole, following the preset reference and [references/page-js.md](references/page-js.md).
5. **Build.** `bun <skill>/cli/index.ts build <dir>` prints the path of `index.html`. Fix every error; for a word warning, move detail into `more`.
6. **Look.** Open the page and walk every screen at a desktop width, at 400 px, and in dark theme, pressing every control. The build checks text and markup, not layout: overlaps, clipped labels and a drawing too small to read are yours to find. Two fixing passes at most, then report what is left.
7. **Deliver** the path of `index.html`, and say what you did not verify.

## Rules for a page

- Each screen has a headline that states the point and a drawing that dominates it. Aim at **25 visible words** per screen; the build fails past **45**. Detail goes in `more` or `panels`.
- Motion teaches a change of state, and the still end state says the same thing: the reader with reduced motion sees only that.
- Output goes under `~/illustrations/<yyyy-mm-dd>-<slug>/` (`ILLUSTRATE_HOME` overrides it), outside the repo you are working in.
- Publishing is a separate request. Publish the page as an artifact only when the user asks for it.
- `--look ink|clay|signal` (or `look` in the page) picks colour and type; `ink` is the default.
