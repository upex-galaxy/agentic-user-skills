# Notes: diagnosing-bugs deck

## Files changed
- `skills/diagnosing-bugs/how-it-works.es.html` and `how-it-works.en.html` (rebuilt on the pilot player, 28 slides, 4 phases, 12 Detail topics, 4 checkpoints of 3 questions).
- `.deck-fleet/diagnosing-bugs/` (plan, log, notes, feedback, grids, delivery marker). Nothing else touched.

## Design
- Phases: Loop (skill phases 1 and 2), Hipótesis (3), Instrumentar (4), Arreglar (5 and 6). Four phases keep the pilot map; the subtitle of each station names the skill phases it covers.
- Tools: Chat, Terminal, VS Code (editor and diff). Hops: Chat→Terminal, Terminal→VS Code, VS Code→Terminal, and back, with the carried object on the token (`Síntoma`, `repro.test.ts`, `hypotheses.md`, `DEBUG-a4f2`, `mensaje commit`, `Informe final`).
- Side routes shown: HITL last resort (skipped unattended), no correct seam (the finding), performance branch (baseline then bisect), no loop with nobody at the keyboard (report ends at Phase 1).
- Cover: Explicit and Implicit both enabled (`SKILL.md` has no `disable-model-invocation`). Highlighted token per language (`última fila` / `last row`).
- No file list dialog: the skill folder has four entries, so the pilot's `references/` dialog was removed.

## Coverage
All seven production slides are in the Detail panel (12 topics). Production text is copied as is. Not copied verbatim: the slide headings and "N de 7" kickers (the narrative replaces them) and the line with the machine path (CONFLICT in feedback.md). One topic is new, `Fase 2 · reproducir y minimizar`, written from `SKILL.md` because the old deck did not cover Phase 2.

## Untested environments
Safari and Firefox (Chromium only). Real touch devices (phone widths emulated). Windows and Linux fonts other than the container's.
