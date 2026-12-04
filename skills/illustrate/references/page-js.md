# page.js

An ES module whose default export is the page. `build` imports it in Bun and bundles it for the browser, so its top level stays free of `window` and `document`. Drawings are functions that return strings. Relative imports work.

```js
export default {
  lang: 'en',            // 'en' or 'es': the interface strings, and the language of your text
  preset: 'concept',
  title: 'Idempotency',
  source: 'Invented example.', // where the facts come from; shown in the map
  look: 'ink',           // optional: ink, clay, signal
  symbols: '',           // optional: extra <symbol> elements
  css: '',               // optional: page styles; prefix your class names
  screens: [ /* below */ ],
};
```

## A screen

| Field | Meaning |
|---|---|
| `id` | lowercase and dashes; it is the URL hash |
| `title` | the headline, plain text |
| `draw(ctx)` | returns one `<svg>`. `ctx.state` is the screen state, `ctx.narrow` is true on a phone |
| `role` | the place of the screen in the preset |
| `short` | name in the map and the top line |
| `eyebrow`, `say` | a label over the headline, one sentence under it |
| `steps` | how many reveals follow the first view |
| `state`, `actions` | initial state, and `name: (state, value) => {}` that mutates it. `reset` is built in |
| `controls(ctx)` | buttons under the drawing: `{ do, label, value?, pressed? }` |
| `out` | one line of result, a string or `(ctx) => string` |
| `more` | HTML of the read-more panel |
| `panels` | `{ key: html }`, opened from the drawing |

Words counted per screen: eyebrow, title, say, drawing text, control labels and `out`. `more` and `panels` are free.

## The drawing

- The `<svg>` has a `viewBox` and an `aria-label`. Use `role="group"` when it holds buttons.
- Draw in a viewBox **360 wide** and about 290 tall: it serves phone and desktop. A wider drawing returns a narrow one when `ctx.narrow`.
- Text takes its font from the classes: none (15), `s` (secondary), `b` (bold), `big`, plus `start`, `ok`, `bad`, `acc`. It is centred on `x`. A `font-size` you set yourself is 13 or more.
- Shapes: `box`, `soft` (highlighted), `fill-acc`, `fill-ok`, `fill-warn`, `fill-bad`, `ln` (line), `dash`.
- Colours come from tokens (`var(--ink)`, `--mute`, `--acc`, `--soft`, `--ok`, `--warn`, `--bad`, `--card`, `--line`), so both themes work.
- Symbols: `<use href="#i-person" width="48" height="48" color="var(--acc)"/>`. Built in: `i-person`, `i-bot`, `i-box`, `i-file`, `i-db`, `i-gear`, `i-bell`, `i-clock`, `i-check`, `i-cross`, `i-eye`, `i-hand`. Your own ids start with another prefix.

## Attributes the engine reads

| Attribute | Effect |
|---|---|
| `data-step="n"` | appears at step n; hidden and out of the tab order before it |
| `data-do="name"` (with `data-value`) | runs the action; the element becomes a keyboard button, so give it an `aria-label` |
| `data-open="key"` | opens `panels[key]` |
| `data-travel="pathId"` (`data-ms`, `data-loop`) | the group, drawn around 0,0, moves along that path of the same drawing; with reduced motion it rests at the end |
| `class="pop"` | enters with a short motion |

Other motion is a CSS animation in `css`. SVG animation tags, `<script>`, `on*` handlers and external resources fail the build: embed an image as a `data:` URI.
