# Notes: show-me-your-work deck

## Files changed
- `skills/show-me-your-work/how-it-works.es.html`
- `skills/show-me-your-work/how-it-works.en.html`
- `.deck-fleet/show-me-your-work/*` (plan, log, grids, notes, feedback, delivery)

## Build
22 slides, 4 phases (Prepare, Record, Audit, Deliver), 4 checkpoints of 3 questions, frames `chat`, `term`, `edit` copied from the pilot player (no new frame). Slide data lives once in a script, with ES and EN side by side, so order, phase IDs, reveal counts, routes and correct answers match. The Spanish deck uses tuteo and no opening ¿ or ¡.

## Coverage (production topic → Detail topic)
All six production slides are in the Detail panel, text copied as is (cards, table cells, example, notes): Portada, Dónde vive y cuándo se activa, Fila start (phase 1); Qué se registra, El formato, Ejemplo, Registrar con log.sh (phase 2); Append-only, Auditoría contra la transcripción (phase 3); Revisión cruzada, Cierre (phase 4). Production slide 2 and 5 were split by card so each card sits in the phase that uses it. The production "El formato" flow became a three-column table (Columna, Significado, Nota) with the same words.

## Narrative additions that are not in the production deck
Each one is traced to `SKILL.md`, `scripts/log.sh`, `agents/openai.yaml` or `agent-orchestration/SKILL.md` ("Brakes and the decision log", the one verified caller): the `.audit/` listing, the `start` row example, the `log.sh` tab and formula behaviour, the audit re-check, the fallback to git when no transcript exists, the cross-model review chat. All commands, hashes and rows in mockups are fictional and carry the EJEMPLO label.

## Untested
Real devices, Safari and Firefox, screen readers, Windows rendering. Only headless Chromium at 1440, 768 and 390, light and dark, with and without reduced motion for the review tool and the hop samples.
