# Notes: session-rescue deck

## Files changed
- `skills/session-rescue/how-it-works.es.html` (new)
- `skills/session-rescue/how-it-works.en.html` (new)
- `.deck-fleet/session-rescue/` (plan, log, notes, feedback, delivery, six contact sheets)

## How it was built
New deck (no production text). Player, CSS, frames and checkpoints come from the approved wake-on deck of this repo (already on the standard); both files are generated from one ES/EN data file, with the first-wave lessons applied on top (cover title `--len`, phone header, phone title bars, token `nowrap` and `max-width`, Detail grid column, cover highlight guard, non-breaking hyphen in the `#via` line).

## Shape
22 slides, 4 phases, 3 questions per checkpoint: Decidir/Decide (chat, terminal), Exportar/Export (terminal x2), Empaquetar/Package (editor x2 on rescue.md), Lanzar y cerrar/Launch and close (terminal, successor chat, OK chat, terminal close, next-skills chat). Frames used: chat, term, edit (all existing). Cover: Explicit `/session-rescue c0ffee11` (Codex `$`, Pi `/skill:`), Implicit sentence matching the description; Implicit enabled (`disable-model-invocation` is not set).

## Coverage
Every topic of SKILL.md, references/brief-template.md, references/lifecycle.md and the export script options is in a Detail topic (13 topics): why, when to rescue, UI vs CLI, setup values, two modes, identify and export (incl. redaction), packet order, ten sections, launch and confirm (incl. rescue prompt, dry run), close, measured limits and unattended runs, lifecycle table, combinations. Plan table in `plan.md` matches.

## Untested
- Output shapes in the terminal frames are illustrative (`{"closed":true}` for `terminal close`, the `agent show` and `agent read` JSON reduced to the fields used); the skill does not document them. Labelled EJEMPLO in the window.
- Real Safari and Firefox; real phones (Chromium emulation only); screen readers.
- The README deck-length wording is another unit's job; not touched.
