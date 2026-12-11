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

## Components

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

## Rules

- Keep diagrams at 9 nodes or fewer; split a bigger one into an overview and a detail screen.
- Text is centered: `x` is the middle of a label.
- Layouts that shrink to an `area` shrink boxes only. Use `maxW` or a smaller `w` when labels stop fitting.
