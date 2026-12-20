# The kit: state data, get the drawing

`import { ... } from 'illustrate/kit'` in `page.js`. The build resolves the name; nothing to install. Each function returns an SVG string or rectangles, so a screen's `draw` is a few lines. Free-hand SVG stays valid beside it (a `draw` may mix both).

## Loop for one drawing

1. Name the nodes and the edges (`[from, to]` pairs).
2. Lay them out: `layered`, `row`, `stack`, `grid`, `radial` or `tree`. The result has `rects` (id to `{x, y, w, h}`), `bounds`, and for `layered` and `tree` also `edges`.
3. Draw: `nodes(L, spec)`, `links(L, opts)`, then `scene(label, L.bounds, body)`.
4. Done when `build` prints no overlap warning and the phone drawing (`ctx.narrow`) has a viewBox of 360 or less. Pass `maxW: 336` to `layered` on phones: a wide left-to-right layout flips to top-to-bottom.

```js
import { layered, links, nodes, scene } from 'illustrate/kit';

draw: (ctx) => {
  const L = layered(['app', 'api', 'db'], [['app', 'api'], ['api', 'db']], { w: 96, h: 76, maxW: ctx.narrow ? 336 : undefined });
  return scene('The app calls the API, which reads the database', L.bounds, `
    ${nodes(L, { app: { text: 'App', icon: 'phone' }, api: { text: 'API', icon: 'api' }, db: { text: 'Database', icon: 'db' } })}
    ${links(L, { cls: 'ln-acc', draw: true, each: (_, i) => ({ step: i + 1 }) })}`);
}
```

A worked page: [examples/kit.page.js](../examples/kit.page.js).

## Diagrams (start here)

Pick by the question the screen answers. Each takes data and returns `{ steps, draw }`: spread it into the screen, `{ id, role, title, ...flow({...}) }`. Every one needs a `label` (the drawing's aria-label), lays itself out, switches to a phone layout on its own, and walks: elements appear in reading order, one engine step each, so scrolling tells the whole story. `walk: false` shows everything at once.

| Question | Component | Data | Example |
|---|---|---|---|
| What moves through which parts? | `flow` | `nodes` (ids or `{ id, text, sub, icon, accent }`), `edges`, `dir`, `layout` | [kit-flow](../examples/kit-flow.page.js) |
| What does a person do, in order? | `steps` | `items` (strings or `{ text }`), `dir: 'right'` for up to 5 short ones | [kit-steps](../examples/kit-steps.page.js) |
| Which option is better? | `compare` | 2 or 3 `options` `{ name, points, pick, icon }` | [kit-compare](../examples/kit-compare.page.js) |
| What happened when? | `timeline` | `events` `{ when, text }` | [kit-timeline](../examples/kit-timeline.page.js) |
| What are the parts of one whole? | `map` | `hub`, `regions` `{ text, sub, icon }` | [kit-map](../examples/kit-map.page.js) |
| Who says what to whom? | `sequence` | 2 to 5 `actors`, `messages` `{ from, to, text, reply }` | [kit-sequence](../examples/kit-sequence.page.js) |

```js
{ id: 'path', role: 'rule', title: 'The order is saved first', say: 'Mail waits in a queue.',
  ...flow({ label: 'Orders save to the store and queue a mail', nodes: ['orders', { id: 'store', icon: 'db' }, { id: 'queue', accent: true }, 'mail'],
    edges: [['orders', 'store'], ['orders', 'queue'], ['queue', 'mail']] }) }
```

- The first element is visible at once; `steps` counts the rest. Do not set `steps` yourself on a screen that spreads a diagram.
- `flow` with more than about 12 nodes or crossing edges: `import { layeredDagre } from 'illustrate/kit/dagre'` and pass `layout: layeredDagre`.
- Text wraps by width. A `sequence` label that cannot fit between its lanes, or an actor name that cannot fit its box, throws at build: shorten it or move the actors closer.
- Done when `build` prints no overlap warning and the phone drawing stays at 360 wide or less. The components give both by construction; your own `draw` code does not.

## Motion

Place these inside your own `draw`, next to diagram or base components. Each draws the END state; the runtime animates toward it, and with reduced motion that end state shows at once (a browser test checks it).

| Piece | Use it for | Call |
|---|---|---|
| `token(pts, { id, label, ms, step, loop })` | a packet travelling a route (a request, a message) | `pts` is an edge route; `id` is unique in the drawing |
| `focus(at, children)` | a spotlight: dim except at step(s) `at` | `at` is a number or a list |
| `lit(n, children)` | progress: dim until step `n`, marked at `n`, normal after | |
| `flow({ walk: 'light' })` | a flow whose ranks light up, nothing hidden | |
| `morph(key, children)` | same thing, new place or colour: moves and fades instead of cutting | also the `key` option of `node`, `group`, `edge`, `chip` |
| `queue(rect, { items, slots, step, label })` | jobs waiting; one item per step and a depth counter | |
| `evaluate({ x, y, w }, { rows, verdict, step })` | rules checked in order, one per step, a last verdict row | rows `{ text, pass }` |

**Persistent stage.** Give the same `key` to an element on several screens, with the same viewBox size, and moving from one screen to the next (or redrawing after a control) slides the element from where it was to where it is. Draw such screens with one shared `box` in `scene(label, box, ...)`. Example: [kit-motion](../examples/kit-motion.page.js).

Rules: one motion idea per screen; show cause and effect, not decoration; `loop` only on a token that stands for a continuous flow.

## Layouts

All take items as ids or `{ id, w, h }` and return `{ rects, list, bounds }`. Options common to all: `w`, `h` (default size), `gap`, `x`, `y` (origin) or `area` (`{x, y, w, h}`: centers the layout and shrinks it to fit; shrinking shrinks boxes, not text).

| Function | Use for | Extra options |
|---|---|---|
| `row(items)`, `stack(items)` | a line of steps | `align` start, center, end |
| `grid(items)` | equal cells | `cols`, `gapX`, `gapY` |
| `radial(items)` | parts around one hub | `hub: { id, w, h }`, `aspect`, `start` |
| `tree(root)` | `{ id, children }` hierarchies | `dir` down or right, `gapX`, `gapY` |
| `layered(nodes, edges)` | flows with branches (3 to 12 nodes) | `dir` right or down, `gapRank`, `gapNode`, `maxW` |
| `layeredDagre(nodes, edges)` from `illustrate/kit/dagre` | bigger or tangled graphs (about 12 nodes up) | like `layered`, no `area`; also returns `points` per edge |

`connect(registry, from, to, { route: 'elbow' })`, `createRegistry`, `anchors`, `nearestEdge` and `union` are exported for custom edges.

## Components (base)

| Function | Draws | Main options |
|---|---|---|
| `scene(label, box, body, pad)` | the `<svg>`: viewBox from the box, aria-label | |
| `node(rect, o)` | box with centered text | `text` (string or lines), `sub`, `icon`, `cls` (`box`, `soft`, `card-fill`), `step`, `anim`, `id` |
| `nodes(L, spec, common)` | one `node` per id of the layout | spec: `{ id: 'Label' \| { text, icon, ... } }` |
| `edge(pts, o)` | line with arrowhead | `cls` (`ln`, `ln-acc`, `ln-ok`, `ln-bad`, `dash`, `flow`), `draw`, `id`, `arrow`, `round`, `step` |
| `links(L, o)` | one `edge` per layout edge | `route`, `each([from, to], i)` for per-edge options |
| `label(x, y, text, o)` | text; array means lines | `cls`, `lh`, `step`, `anim` |
| `group(children, o)` | children revealed together | `step`, `anim`, `delay`, `aria` |
| `icon(name, x, y, size, color)` | a symbol | color: `ink`, `acc`, `ok`, `warn`, `bad` |
| `callout(rect, text, o)` | note box | `tail: [x, y]`, `cls` |
| `chip(x, y, text, o)` | pill label centered on a point | `cls`, `textCls` |
| `textWidth(s, size)`, `fitWidth(text, pad)` | width estimates for sizing nodes | |

Motion options (`step`, `anim`, `delay`, `draw`) are the engine attributes of [page-js.md](page-js.md); `step` numbers count against the screen's `steps`.

## Icons

The 24 base symbols of [page-js.md](page-js.md) plus 26 stroked kit icons: `laptop phone desktop server cloud internet firewall load-balancer gateway log queue cache bucket backup search api request response sync alert terminal pipeline monitoring test vpn dns`. A kit icon is written into the page only when `page.js` names it. Credits: [THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md).

## Mockups

`uiWindow`, `uiTabs`, `uiRow`, `uiButton`, `uiBadge`, `uiStatus`, `uiCode`, `uiTerminal`, `uiApiCall`, `uiCard`, `uiCursor`, `uiClick`, `uiHit`, `uiSlot` draw a real interface and what runs under it. Method and rules: [mockups.md](mockups.md).

## Rules

- Keep diagrams at 9 nodes or fewer; split a bigger one into an overview and a detail screen.
- Text is centered: `x` is the middle of a label.
- Layouts that shrink to an `area` shrink boxes only. Use `maxW` or a smaller `w` when labels stop fitting.
