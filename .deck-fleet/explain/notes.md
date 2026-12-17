# Notes: explain deck

Files changed: `skills/explain/how-it-works.es.html`, `skills/explain/how-it-works.en.html` (rebuilt on the test-automation pilot player), plus this folder.

Structure: 24 slides, 4 phases (Preparar, Escribir, Comprobar, Entregar), 12 checkpoint questions, 13 Detail topics. Two new frames: `sheet` (Visor/Viewer, contact sheet) and `player` (Navegador/Browser, HTML preview). The release demo is a side route inside phases 1 to 3 (record, review, deliver) rather than a fifth phase.

Coverage: all 8 production sections map to Detail topics (Portada, Cuándo, Preferencias, Primer paso, Flujo, Piezas with 13 families, Estilos y audio with the 3 original stills, Demo de release split into what it is / commands / before recording and the video review). cover.cjs reports 4 "missing" items that are only markup differences: the "N de 8" kickers (dropped on purpose), the "Entre new y build" paragraph now under a heading, the presets sentence and the +38 s sentence split by code spans.
Added topics from the skill (flagged in the topic): Reglas de la escena (SKILL.md hard rules) and Entrega de un demo (references/delivery.md).

Untested: real Safari/Firefox, a screen reader, real touch devices. Terminal output in the frames is illustrative (labelled Ejemplo); command names come from `cli/index.ts --help`. Repo check: `bun run lint:check` passes; no E2E run.
