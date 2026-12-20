# page.js contract

An ES module whose default export is the page. `build` imports it in Bun and bundles it for the browser, so its top level stays free of `window` and `document`. Drawings are functions that return SVG strings. Relative imports work, and so does `import { ... } from 'illustrate/kit'` ([kit.md](kit.md)).

```js
export default {
  lang: 'es',            // 'en' or 'es': UI strings and text language
  preset: 'concept',     // 'concept' | 'system' | 'procedure' | 'pitch' | 'inverse'
  look: 'mentor',        // 'executive' | 'developer' | 'mentor' | 'playful' | 'editorial'
  title: 'Idempotencia',
  source: 'Ejemplo inventado.', // shown in the map
  symbols: '',           // optional: extra <symbol> elements (prefix ids outside i-*)
  css: '',               // optional: extra styles (prefix class names)
  screens: [ /* below */ ],
};
```

## A screen

| Field | Meaning |
|---|---|
| `id` | lowercase letters, digits and dashes; becomes the URL hash `#id` |
| `title` | headline, plain text (punchline of the visual) |
| `draw(ctx)` | returns one `<svg>`. `ctx.state` is the screen state, `ctx.narrow` is true on phones (`<= 820px`) |
| `role` | required slot in the chosen `--preset` |
| `short` | short label in the map and progress rail tooltips |
| `eyebrow`, `say` | small category over the headline, one crisp sentence under it |
| `bot` | `string \| string[]`: 1–2 short rectangular chat bubbles from the robot companion explaining the slide (toggled with `B`, exempt from the 45-word cap) |
| `steps` | number of progressive reveals (`data-step="1..n"`). Auto-choreographed on scroll, steppable with `→`/`←` |
| `state`, `actions` | initial state and `name: (state, value) => {}`. Built-in actions: `reset`, `replay`, `jump` |
| `controls(ctx)` | buttons under the drawing: `{ do, label, value?, pressed? }` |
| `out` | one line of live feedback: string or `(ctx) => string` |
| `check` | optional active retrieval widget: `{ prompt, options: [{ label, ok?, feedback }], fixed? }`; options are shuffled once per page load (`fixed: true` keeps the order) |
| `stage` | `true` adds a full-screen button; `Shift` + arrows move between staged graphics ([stage-and-quiz.md](stage-and-quiz.md)) |
| `quiz` | optional, after the graphic: one question or up to three, in five formats with random order ([stage-and-quiz.md](stage-and-quiz.md)) |
| `more` | HTML of the "Ver más / Read more" centered popup (`Enter` or `d`) |
| `panels` | `{ key: html }`, opened in the centered popup by `data-open="key"` inside the drawing |

Visible words counted per screen: `eyebrow`, `title`, `say`, SVG text, `controls` labels, and `out`. Goal: **<= 25**; hard cap: **45**. `more`, `panels`, `check`, `quiz`, `bot` and mockup text (`<text class="mk">`, [mockups.md](mockups.md)) are exempt.

## The drawing

- Every `<svg>` needs a `viewBox` and an `aria-label`. Use `role="group"` whenever it holds `data-do`, `data-open`, or `data-jump`.
- Desktop can use a comfortable canvas (e.g. `viewBox="0 0 520 320"` or `360 290`); when `ctx.narrow` is true, `viewBox` width must be **<= 360**.
- Internal SVG `id`s are auto-scoped per screen at runtime, so you can reuse `#wire` or `#route` freely across screens.
- **SVG text is centered by default** (`text-anchor: middle` in the engine CSS, so `x` is the middle of the label). A left-aligned label needs `class="start"`, a right-aligned one `class="end"`. Forgetting `start` makes labels that share an `x` overlap; the build warns when two `<text>` boxes clearly overlap.
- Text classes: default (15px), `s` (secondary/muted), `b` (bold), `big` (32px), `mono`, `start`, `end`, `ok`, `bad`, `warn`, `acc`, `on-acc`. Any explicit `font-size` must be `>= 13`.
- Shape & line classes: `box`, `soft`, `card-fill`, `fill-acc`, `fill-ok`, `fill-warn`, `fill-bad`, `ln`, `ln-acc`, `ln-ok`, `ln-bad`, `dash`, `flow`, `shadow`, `glow`.
- Built-in symbols (`<use href="#i-name" width="40" height="40" color="var(--acc)"/>`):
  `i-person`, `i-users`, `i-bot`, `i-box`, `i-file`, `i-db`, `i-gear`, `i-bell`, `i-clock`, `i-check`, `i-cross`, `i-eye`, `i-hand`, `i-rocket`, `i-shield`, `i-key`, `i-lock`, `i-unlock`, `i-spark`, `i-bug`, `i-code`, `i-git`, `i-target`, `i-layers`.

## Interactive & motion attributes

| Attribute | Effect |
|---|---|
| `data-step="n"` | revealed at step `n` (auto-choreographed on scroll, or via `→`/`Space`) |
| `data-draw` | animates an SVG path/line drawing itself on (`data-ms`, `data-delay`) |
| `data-travel="pathId"` | moves a group (drawn around `0,0`) along `#pathId` with easing (`data-ms`, `data-delay`, `data-ease="in-out\|out\|linear"`, `data-orient="auto"`, `data-loop`) |
| `data-count="N"` | counts a `<text>` element up to `N` (`data-from`, `data-ms`, `data-delay`, `data-prefix`, `data-suffix`, `data-sep`) |
| `data-anim="kind"` | CSS motion triggered on view/replay: `pop`, `rise`, `slide-l`, `slide-r`, `zoom`, `grow-x`, `grow-y`, `pulse`, `float`, `shake`, `flow` (supports `data-delay="ms"`) |
| `data-do="name"` | runs `actions[name]` (or built-in `reset`, `replay`, `jump`) with optional `data-value`; give it an `aria-label` |
| `data-open="key"` | opens `panels[key]` |
| `data-jump="screenId"` | smoothly jumps to another screen (validated at build time) |
| `data-hit="id"` / `data-slot="id"` | a part of the drawing a `point` quiz question can ask for / a blank of a `fill` question |

All motion respects `prefers-reduced-motion: reduce` by jumping directly to the final state. SVG SMIL tags (`<animate>`, `<animateMotion>`), `<script>`, `on*` handlers, and external URLs fail the build.
