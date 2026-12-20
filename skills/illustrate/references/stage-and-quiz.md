# Stage and quiz: the graphic full screen, then a question

Two optional fields on a screen: `stage: true` and `quiz`. Both belong to the default flow format (not the `scroll` format).

## Stage: full screen, distraction free

`stage: true` adds a **Full screen** button (key `F`) under the graphic. The same graphic then fills the window: title bar, the drawing at full size, its controls and output, nothing else. It replays from its first step when it opens.

| Key (inside the stage) | Does |
|---|---|
| `Shift` + `→` / `Shift` + `←` (or `Shift` + `N` / `Shift` + `P`) | next or previous staged graphic, without closing the stage |
| `→` / `←` / `Space` | step forward or back inside the graphic |
| `R` | replay it |
| `Q` | open or close its quiz |
| `Esc` | close the quiz, then the stage |

- The staged set is every screen with `stage: true`, in page order. The bar shows "Graphic 2 of 3" and disables the arrow at either end.
- Put `stage: true` on screens whose drawing carries the explanation (a mockup, a flow with steps). A screen that is only a headline and a note does not need it.
- Screens outside the staged set are never skipped silently: the stage only walks the set, and closing returns to the last one viewed.

## Quiz: optional, error-based

`quiz` is one question or a list of up to three. The reader opens it with **Test yourself** (key `Q`) under the graphic; `Esc`, the close button or `Shift` + arrows in the stage dismiss it at any moment. Nothing in the page depends on it.

**Error-based learning.** After an answer the card shows why **every** option works or fails, the reader's pick marked, then offers the next question or a retry. The retry draws a new random order.

**Random order.** The runtime shuffles options, items and chips with `crypto.getRandomValues` on every attempt. Write options in any order; never write one that points at another ("all of the above", "A and B", "option C"): the build rejects those.

| `kind` | Fields | The reader |
|---|---|---|
| `choice` (default) | `options: [{ label, ok, feedback }]`, 2 to 5, exactly one `ok` | picks one (keys `1`-`5`) |
| `scenario` | a `choice` plus `situation` (a real case, HTML) | decides inside a situation |
| `order` | `items` written in the CORRECT order (3 to 7), optional `{ label, feedback }` | drags the cards or uses the arrows, then checks |
| `point` | `hits: { id: { label, ok, feedback } }`, exactly one `ok`, and `data-hit="id"` in the screen's drawing (`uiHit` does it) | clicks the part of the graphic that answers |
| `fill` | `slots: { id: 'answer' }`, `distractors: []`, `feedback: { label: why }` for every label, `draw({ fills, marks, sel, narrow })` with a `data-slot` per slot (`uiSlot`) | taps pieces into the blanks, then checks |

Common fields: `prompt` (required), `explain` (one sentence after the answer), `miss` (a point question's text for a click outside every hit).

### Writing a quiz

1. **Ask about a consequence the graphic just showed**, never about a definition ("what happens if the check fails" beats "what is a check").
2. **Pick the format by the graphic:** a mockup or any drawing with distinct parts gets `point`; a flow gets `order` or `fill`; a decision with a situation gets `scenario`; a plain claim gets `choice`. Vary the formats on one page.
3. **Every distractor is a plausible mistake**, and its `feedback` names the real reason it fails in one sentence.
4. **One idea per question**, short labels of similar length.
5. Done when each option or hit teaches something even to a reader who picked it wrongly.

The inline `check` field stays as the lightest form (one question, always under the graphic); its options are also shuffled once per page load (`fixed: true` keeps the authored order for the rare option that depends on it).

Worked page with all five formats: [examples/mockup-github.page.js](../examples/mockup-github.page.js).
