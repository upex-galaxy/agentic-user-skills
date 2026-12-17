# Notes: blast-radius deck

## Files changed
- `skills/blast-radius/how-it-works.es.html`, `how-it-works.en.html` (rebuilt on the pilot player, 23 slides each).
- `.deck-fleet/blast-radius/` (plan, log, notes, feedback, delivery, grids).

## Narrative
Cover, invocation (person asks; doubtful diff), folder tree, then 4 phases with a map and a 3-question checkpoint each:
Read (terminal, VS Code diff), Choose (chat: the fact, certainty ladder), Search (terminal grep, VS Code library, chat risks), Prove (VS Code script, terminal run, chat many models, report window, chat /humanizer).
Fictional example throughout: PR #88, `cache.ts`, `cache-lib`, `metrics.ts`. Every window carries the EJEMPLO / EXAMPLE tag.
A new frame kind `report` (a writeup window built from the pilot's `.document` and `.entry` styles) shows the five-part handback.

## Coverage
All six production slides map to six Detail topics (Portada, Cuándo se activa, Los seis pasos, Cinco niveles de certeza, Honestidad sobre cada riesgo, Qué entrega). `cover.cjs` reports only the slide counters, the "Skill · blast-radius" tag and the machine path as unmatched. The step-3 note moved from the six-steps slide to the Search topic.

## Untested
Real devices and Safari/Firefox; only headless Chromium at 1440x900, 768x1024, 390x844, dark and light, motion reduced for the sweep, motion enabled for hop captures at 390. `bun run types:check` and tests not run (lint only, per brief).
