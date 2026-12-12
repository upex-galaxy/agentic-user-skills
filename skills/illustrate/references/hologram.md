# Look `hologram`: the diagram as a projection

`--look hologram` (alias `lumen`) on any `page.js`. The drawings stay as written; a HUD layer (`engine/hud.js`, `engine/hud.css`) is bundled only for this look. Offline, system fonts, dark by default (`T` gives a pale blueprint).

## What the layer adds

| The reader sees | It comes from |
|---|---|
| Boot rings, perspective floor, drifting particles, scanlines | the look |
| Each stage framed as a projection: brackets, `eyebrow` as caption, sweep, projector ring, tilt under the pointer | every screen |
| Light running along the wires | paths with `ln`, `ln-acc`, `ln-ok`, `ln-bad` (`dash` paths stay still) |
| A reticle locking on what just appeared, and a log line with its words | `data-step` and `data-lit` elements |
| A guide core that types the `bot` lines | `bot` |
| Guided tour (`P` or the header button): presses Next on a clock; any navigation key, wheel or touch hands control back | steps and screens |
| Voice (`V`, off by default): the system voice reads the headline and the guide lines | `speechSynthesis`, when the browser has a voice |

With reduced motion the page keeps the frames and drops boot, particles, sparks, typing and tilt.

## Design for it

- Give every screen `steps`, or spread a kit diagram: the reticle, the log and the tour walk only what appears.
- Draw connections with `ln-acc` or kit edges, from source to target: the light travels along the path's own direction.
- Put real words inside each revealed group (the first three `<text>` lines become the log).
- Keep one `token` or `morph` idea per screen; the sparks already give constant motion.
- A node with an icon, a label and a `sub` needs `h` of 88 or more.

## Verify

`finalize <dir> --look hologram`, then in a real browser: `P` advances through steps and screens, an arrow key stops it, `T` switches to the blueprint, and the console stays empty.
