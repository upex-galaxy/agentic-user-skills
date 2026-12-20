# Rules for every page

- **Scroll-first, zero-click story:** a reader who only scrolls (or presses `↓`) must get the complete explanation. Interactive buttons and `check` deepen understanding; they never lock away essential meaning.
- **Short visible copy:** aim at **25 visible words** per screen; the build fails past **45**. Put nuance, edge cases, links and exact terms in `more`, `panels`, or `check` feedback.
- **Robot companion per screen (`bot`):** write 1 to 2 short chat bubbles on every screen in a natural, informal companion voice ([teaching-guide.md](teaching-guide.md)). Explain why the slide matters; never repeat the headline. Readers hide or show the robot with `B`.
- **SVG text is centered:** the engine sets `text-anchor: middle`, so `x` is the label's middle. Left-aligned labels need `class="start"` (right-aligned: `end`). The build warns on overlapping `<text>` boxes; fix them ([page-js.md](page-js.md)). Kit components avoid this by construction.
- **Intentional motion:** use `data-draw`, `data-travel`, `data-count`, `data-anim`, `data-step` or the kit's motion pieces to show cause and effect, never decoration. The still end state says the same as the animation, for `prefers-reduced-motion`.
- **Clean cross-links:** use `{ do: 'jump', value: 'screen-id' }` or `data-jump="screen-id"` instead of mutating `location.hash`.
- **Optional means optional:** `stage` and `quiz` only add; scrolling alone still tells the whole story, and every quiz closes with `Esc` or `Shift` + arrows.
- **Zero repo footprint:** output lands under `~/illustrations/<yyyy-mm-dd>-<slug>/` (`ILLUSTRATE_HOME` overrides it). Never write inside the consumer repo or the skill folder.
- **Screen-share safe:** the reader may show the page to others, so it carries no emails, client names, ids or secrets unless the brief asks for them.
- **Publishing is separate:** publish as an artifact only when the user asks.
- **Language:** the user's language, else their message's; one language in every visible string. `es` and `en` are built in. Spanish uses closing `?` and `!` only (never `¿` or `¡`).
