# Mockups: draw the real interface, then what runs under it

A diagram explains a model. A **mockup** explains the tool the reader will actually open: it reproduces the screen, lets the reader press the real button, and shows the request, the rules and the result beneath it. Use it when the topic is a product, a page or a workflow the reader uses or must judge ("what does Merge do", "what happens when I submit this form"). Keep a plain diagram for flows with no screen.

## Loop

1. **Capture the screen first.** Open the real page (public docs, a screenshot the user gives, or `playwright-cli` on a page you may open) and note its regions top to bottom, its exact labels and its states (enabled, blocked, done). Draw from that list, never from memory of what such pages "usually" show.
2. **Choose the one control** that makes the story: the button, the field, the toggle. That control is where the cursor lands.
3. **Choose the hood.** What the tool does after the click: a request (`uiApiCall`), the rules it checks (`uiCard`), the state it changes (`uiCard`, `uiCode`, `uiTerminal`). Three cards at most; name each with a plain title.
4. **Walk it with steps.** Step 1 the cursor and the click, then one card per step, each joined by an edge that draws on. The still end state shows the whole story.
5. **Add the failing path** as a control (`{ do: 'toggle', label: 'Make a check fail' }`): the same drawing with the refusal, so the reader sees why the rule exists.
6. **Mark honest limits** in `source` and `more`: "an illustration, not a screenshot", and which parts are the public API versus the page's own calls.

## Pieces (`illustrate/kit`)

| Piece | Draws |
|---|---|
| `uiWindow(rect, { kind: 'browser' \| 'app' \| 'terminal', url, title }, children)`, `uiBody(rect, opts)` | the frame, and the usable area inside it |
| `uiTabs`, `uiRow`, `uiBadge`, `uiStatus`, `uiButton`, `uiCode` | the parts of a page: tabs, list rows with check marks, pills, buttons, code or diff lines |
| `uiTerminal(rect, lines)` | a terminal; lines that start with `$ ` are commands |
| `uiApiCall(x, y, w, { method, title, lines })`, `uiCard(rect, { title, lines })`, `apiCallHeight(n)`, `cardHeight(n)` | the hood: a request and a titled record, with their heights for stacking |
| `uiCursor(pts, { id, step })`, `uiClick(x, y, { step })` | a pointer that travels to the control, and the click ring |
| `uiHit(id, rect, children)`, `uiSlot(rect, id, { text })` | targets for a `point` and a `fill` quiz question |

Every piece takes the motion options of the base components (`step`, `anim`, `delay`) and uses the look's colour tokens, so it follows light, dark and every look.

## Rules

- All mockup text is class `mk`: the build does not count it as page copy (the 25-word goal applies to your own words), and it is clipped to its box. Write the page's own words outside the mockup.
- Real names for the screen, invented names for people, repositories and numbers. No logos or brand marks: a layout is enough.
- Keep the screen faithful in structure (order, labels, states) and plain in decoration. Unfaithful detail teaches the wrong tool.
- The phone drawing is at most 336 wide: stack the hood under the window (the example does this with `ctx.narrow`).
- Put `stage: true` on a mockup screen: it needs the room.
- Done when the first screen of the mockup is recognisable as the real tool to someone who uses it, and the hood explains the click without the headline.
