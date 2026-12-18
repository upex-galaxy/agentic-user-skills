LESSON: Detail panel wider than the phone. At 390 the `#reader` dialog content was 450 to 509 px wide and clipped on the left, even with `#topic{max-width:100%}`. Detect: measure `#reading.clientWidth` against the viewport for each topic. Fix: `#reader[open]{grid-template-columns:minmax(0,1fr)}` and `.refSelect,.refHead{min-width:0}`.
LESSON: `.chip` wraps ("exi t 0") in scaled previews at 390; add `.chip{white-space:nowrap}`.
STANDARD: a skill with no production deck: Detail topics come straight from SKILL.md and references; no CONFLICT possible.
STANDARD: the `session` frame (wake-on) fits a coordinator closing a blocked tab; the tally line shows open predecessor tabs going 1 to 0.
DOUBT: the Orca outputs shown (`list --include-visual-layouts` JSON shape, `{"ok": true}`, `terminal_handle_stale` text) are illustrative; SKILL.md only names `"ok": true` and `terminal_handle_stale`. Ely may want to replace them with real output.
DOUBT: the cover implicit sentence names `/session-rescue` as the caller; SKILL.md lists no callers, so it comes from session-rescue/SKILL.md and lifecycle.md (verified).
