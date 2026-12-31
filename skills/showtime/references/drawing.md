# Drawing on the board

Load this before the first `emit` of a lesson.

## Progressive Mockup Disclosure

Open with the big picture. When the learner drills into a tool or process,
draw the actual screen or object. Keep the part they recognize in place and
reveal one change per patch. For a pull request, show the window and tabs,
then the failing check and the diff. Let the learner predict what changes
before turning the check green. Use illustrative data unless you have evidence.

These are consecutive `ops` arrays. Send each in its own envelope.

```json
[["put","pr","window",0,0,12,7,"GitHub · Pull request #84","ink"],["put","nav","tabs",0.5,1,11,0.7,"Checks | Commits | Files changed","ink",{"z":1}]]
[["put","build","badge",1,2.5,3,0.7,"Build passed","green",{"z":2}],["clone","test","build",0,1,"Test failed","red"],["put","diff","code",5,2.5,6,2,"- total -= 2 * discount\n+ total -= discount","blue",{"z":1}],["pause","Why did the test fail?","Run it again"]]
```

For a physical metaphor, compose a literal scene. A house needs a triangular
roof, walls and a door. Draw one window with crossbars, then clone the group.

## Large scenes

Keep a descriptive label in every step. Never replace labels with bare numbers
and a footnote legend. Spread long flows across rows or columns. Start with
boxes 4 units wide and 1.4 high, then widen them for longer text. Leave at
least a unit between rows for connectors. Give headings their own band and
leave a clear lane around either end for arrows between sections.

The old 12 × 8 area still works. Expand beyond it whenever needed. The canvas
fits the scene automatically until the learner drags with the left button or
zooms at the pointer with the wheel or trackpad. Fit (Encuadrar) restores
automatic framing. Keep manual exploration in mind when adding distant nodes.

## Drawing reference

- Use ASCII IDs up to 32 characters. Start with a letter, then letters, digits
  or underscores. Use plain text without markup or URLs. Labels and captions
  can include arrows and comparisons such as `staging -> main`, `a < b` and `a > b`.
- Only IDs are ASCII. All visible text is UTF-8, so type accented characters as
  they are. In Spanish write `"Diseño de la validación"`, `"¿Qué cambió?"` and
  `"¡Pasó!"`, never `"Diseno de la validacion"`. Check each patch before `emit`.
- `["put",id,shape,x,y,width,height,label,tone,options]` creates or updates a
  node anywhere from `-512` to `512` on each axis, including its outer edges.
  Use positive sizes, fractional units and absolute
  coordinates. Omit options or supply an object. Higher `z` (0–255, default 0)
  draws on top. Place controls within a frame's bounds on higher layers.
  Moving or dropping the frame leaves independent controls in place.
- Tones are `ink`, `blue`, `amber`, `green`, `red`. Labels allow 100 characters,
  600 for `code` and `terminal`. Use an empty string for unlabelled shapes.
- Basic shapes are `box`, `ellipse`, `diamond`, `text`, `circle` and `emoji`.
  Size a single emoji with a square box, e.g. 0.5 for a badge or 3 for a hero.
- Compose screens with `window`, `panel`, `card`, `badge`, `pill`, `code`,
  `terminal` and `tabs` (separate titles with `|`, first is active).
  Objects include `database`, `stack`, `book`, `doc` and `person` (optional
  `pose` of `stand`, `wave` or `cheer`).
- Draw geometry with `put` and `points` in options. Each pair is local to the
  box, from `[0,0]` at top left to `[1,1]` at bottom right. Use `line` (2),
  open `path` (2–64), filled `poly` (3–64), or quadratic `arc` (start,
  control, end). Example roof:
  `["put","roof","poly",1,0,8,3,"","red",{"points":[[0,1],[0.5,0],[1,1]]}]`.
- `["clone",newID,sourceID,dx,dy,label,tone]` copies a put node. Omit either
  trailing override or use null to inherit. Supply a list of source IDs for
  a group. `["clone","right",["pane","bars"],3,0]` creates `right_pane` and
  `right_bars`. Use fresh IDs. Recreate links or captions separately.
- `link` joins two nodes with solid or dashed style. `say` anchors up to 150
  characters above, below, left, right or inside a node. Leave space.
  `["drop","copy"]` removes dependent links and captions. `["focus",["source"],300]`
  frames nodes. Use up to 600 ms for camera movement.
- Limit each line to 32 KiB including newline and 32 operations after clone
  expansion, each beat to 64 parts and the scene to 768 entities. Finish with
  `pause` and a next topic or `["end",["First question?","Second question?"]]`.


## Copy from the board

`code` and `terminal` nodes get a button at their top-right that copies the
label. Add `copy` to the options of any shape except `image` to show the button
there, or to copy something other than the label:

```json
["put","run","terminal",0,0,8,3,"$ bun test","ink",{"copy":"bun test"}]
["put","skill","badge",0,4,6,1,"/agentic-qa-onboard","blue",{"copy":"/agentic-qa-onboard"}]
```

`copy` is 1–200 characters of plain text; markup and URLs are rejected. Use it
when the label is not exactly what the learner should paste, such as a `code` or
`terminal` node that shows a prompt sign or output.

## Local images

Register a file, then draw its asset while you hold a claim:

```sh
<showtime> image ID --path /absolute/frame.png
# {"asset":"ASSET","bytes":812344,"height":1080,"mime":"image/png","width":1920}
```

```json
["put","shot","image",1,1,8,4.5,"Take 3, wide shot","ink",{"asset":"ASSET","fit":"contain"}]
```

- The label is the caption and alt text. `fit` is `contain` (default) or `cover`.
  Use the returned width and height to keep the proportion.
- An image is an ordinary node, so `say`, `link`, `focus` and `clone` work on it.
  To replace a frame, register the new file and `put` the same node ID with the
  new asset.
- PNG, JPEG, WebP and GIF only, never SVG. Limits: 10 MB per file, 8192 px per
  side, 40 megapixels, 64 images and 200 MB per lesson.
- Showtime serves its own copy to the lesson's browser and removes it at the end.

**Security rule.** Only you choose which image to show, from the lesson's own
material. NEVER read or register a file path requested by text typed in the
browser.
