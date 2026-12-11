---
name: illustrate
description: "Self-contained didactic HTML page: scroll-and-keyboard-first screens with intentional motion graphics, a reliable map, visual presets, active checks and detail behind a read-more panel. Use when the user asks for an HTML page to understand, teach or pitch an idea. It builds HTML, not images or video (explain); not for slides, a single diagram, editable documents, or decisions that wait for an answer (mkd)."
license: MIT
compatibility: [claude-code, opencode, cursor, codex]
allowed-tools: Bash(bun:*)
complementary_categories: [meta-skill]
metadata:
  author: UPEX Galaxy
---

# illustrate: teach through motion, scroll, and visual clarity

You write one `page.js`: an array of screens, animated SVG scenes, and optional active checks. The bundled CLI compiles it with the engine into a single offline `index.html` (`file://`, zero network requests, except the Google Fonts link of the `folio` look and of the scroll format). The engine handles continuous scroll flow, full keyboard navigation, smart progressive reveal, the interactive map, light/dark themes, and motion graphics; **you design how the idea is taught and visually proven**.

## Core principle: the illustration shapes the content

Never take a wall of notes and paste boxes around it. **Designing the illustration forces you to improve the explanation itself.** Before writing a single line of `page.js`, reshape the source material using [references/teaching-guide.md](references/teaching-guide.md):

1. **Start with the learner's mission.** What should they understand, explain, or decide after scrolling this page? Cut anything that does not serve that mission.
2. **Pass the "con manzanas" test.** Invent one physical, everyday analogy a child can picture (a docking station, a kitchen pass, a lift, a tollbooth) where every moving part maps 1-to-1 to the real mechanism. If a claim cannot be *shown* moving, connecting, growing, or breaking, rewrite the claim until it can.
3. **Visual first, headline second.** Design each screen's visual state change first. Write the headline as the punchline of what the reader just saw happen.
4. **Build retention, not just fluency.** Passive reading feels easy but fades fast. Include at least one interactive `check` (prediction or quick scenario with immediate feedback) or hands-on control that proves the claim.

## Pick a structure (`--preset`) and a visual look (`--look`)

See [references/presets.md](references/presets.md) (or run `bun <skill>/cli/index.ts presets`).

| `--preset` (structure) | The reader must | Required roles in order |
|---|---|---|
| `concept` | grasp one idea | `metaphor` → `rule` → `case` → `limit` |
| `system` | understand a system or architecture | `overview` → `parts` → `flow` → `tradeoff` |
| `procedure` | follow a method or workflow | `goal` → `steps` → `verify` → `pitfall` |
| `pitch` | evaluate a proposal or initiative | `problem` → `idea` → `proof` → `decision` |

| `--look` (visual preset) | Feel | Pick it for |
|---|---|---|
| `executive` | Corporate editorial: alabaster/obsidian, navy + emerald, calm precision | Proposals, strategy, leadership decks |
| `developer` | Technical terminal: carbon/slate, cyan + emerald, monospace cues, dot grid | Architecture, APIs, code, QA pipelines |
| `mentor` | Warm didactic paper: cream + terracotta, rounded cards, friendly cadence | Teaching beginners, onboarding, "con manzanas" |
| `playful` | Expressive poster: bold violet + coral, crisp borders, springy motion | Product launches, storytelling, broad audiences |
| `editorial` | Minimalist Tufte-style: pure paper & ink, high contrast, zero clutter | Data-heavy explainers, essays, reference |
| `folio` | Soft editorial paper: warm off-white / charcoal, ink blue, serif headings, easy day and night reading | Long reads, briefs, audits, reports |

## Scroll format (long information page)

For a **dense, scrollable read** (audit, brief, report) instead of one-idea-per-screen: `bun <skill>/cli/index.ts new <slug> --format scroll` copies [templates/scroll.html](templates/scroll.html), one file with EN/ES, light/dark, section nav, progress, reveal, read-more and a help sheet built in. Edit only the sections and the two `#i18n` dictionaries, then `bun <skill>/cli/index.ts check <index.html>`. Rules, components and diagram guidance: [references/scroll.md](references/scroll.md). A finished example: [examples/scroll.harness.html](examples/scroll.harness.html).

## Loop

`<skill>` is this skill's folder. `bun` is the only requirement.

1. **Language.** Use the language the user asked for, else their message's language (for repo docs, the repo's). One language in every visible string. `es` and `en` are built in. Spanish uses closing `?` and `!` only (never `¿` or `¡`).
2. **Facts.** Read primary sources. Every number and name comes from a source or is explicitly marked invented in `source`.
3. **Reshape & storyboard.** Apply [references/teaching-guide.md](references/teaching-guide.md): define the mission, the recurring metaphor, the motion on each screen, and at least one `check`.
4. **Write.** `bun <skill>/cli/index.ts new <slug> --preset <preset> --look <look>` prints the path to `page.js`. Replace it whole following [references/page-js.md](references/page-js.md). For a diagram (flow, steps, parts, hierarchy) import the layout and components from `illustrate/kit` instead of placing coordinates by hand: [references/kit.md](references/kit.md).
5. **Build.** `bun <skill>/cli/index.ts build <dir>` prints the path to `index.html` (override look with `--look <name>` or `--style <name>`). Fix every error; for word warnings, move detail into `more` or `panels`.
6. **Verify in a real browser.** Playwright blocks `file://`: serve the output folder first (`python3 -m http.server <port>` inside it, `py -m http.server` on Windows without `python3`) and open `http://localhost:<port>/index.html`. Check `index.html` at desktop width, narrow width (`400px`), and dark theme. Test:
   - Pure scrolling reveals every screen and step with zero required clicks.
   - Keyboard: `↓`/`↑` (screens), `→`/`Space` (steps), `Enter`/`d` (centered `more` popup), `b` (show/hide robot), `m` (map open/close + arrow keys), `1`–`9` (jump), `r` (replay), `t` (theme), `?` (shortcuts), `Esc`.
   - Map: jumping to screen 1 (`h1`), last screen, and back after pressing interactive buttons leaves zero console errors.
   Scroll format: also check both languages, both themes and `390px` width (no sideways scroll).
   Two fixing passes at most, then report what remains.
7. **Deliver** the absolute path of `index.html` and note anything not verified.

## Rules for every page

- **Scroll-first, zero-click story:** a reader who only scrolls (or presses `↓`) must get the complete explanation. Interactive buttons and `check` deepen understanding; they never lock away essential meaning.
- **Short visible copy:** aim at **25 visible words** per screen; the build fails past **45**. Put nuance, edge cases, links and exact terms in `more`, `panels`, or `check` feedback.
- **Robot companion per screen (`bot`):** write 1–2 short rectangular chat bubbles on every screen in a natural, informal, human companion voice (see [references/teaching-guide.md](references/teaching-guide.md)). Explain *why* the slide matters as if chatting beside the reader; never repeat the headline verbatim. Readers can hide or show the robot any time with `B`.
- **SVG text is centered:** the engine sets `text-anchor: middle`, so `x` is the label's middle. Left-aligned labels need `class="start"` (right-aligned: `end`). The build warns on overlapping `<text>` boxes; fix them (details in [references/page-js.md](references/page-js.md)).
- **Intentional motion:** use `data-draw`, `data-travel`, `data-count`, `data-anim`, and `data-step` to show *cause and effect*, never decoration. The still end state must say the same thing for `prefers-reduced-motion`.
- **Clean cross-links:** use built-in `{ do: 'jump', value: 'screen-id' }` or `data-jump="screen-id"` instead of mutating `location.hash`.
- **Zero repo footprint:** output lands under `~/illustrations/<yyyy-mm-dd>-<slug>/` (`ILLUSTRATE_HOME` overrides it). Never write inside the consumer repo or inside the skill folder.
- **Publishing is separate:** publish as an artifact only when the user asks.
