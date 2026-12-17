# notes: domain-modeling

Files changed: `skills/domain-modeling/how-it-works.es.html`, `skills/domain-modeling/how-it-works.en.html` (rebuilt from the test-automation pilot player, 23 slides, 4 phases, 4 checkpoints of 3 questions).

Phases: 1 Desafiar (GLOSSARY.md editor, chat), 2 Probar (chat, terminal), 3 Escribir (terminal, editor, chat), 4 Decidir (chat, ADR editor, chat). Carried objects: Cancelación, GLOSSARY.md, ADR-0003, grill-with-docs.

Coverage: all six production slides map to Detail topics (Portada, Cuándo se activa -> phase 1; En la sesión -> 2; Dónde escribe -> 3; Reglas, Cierre -> 4). `cover.cjs` reports only slide counters and the machine-path line as not found (both intended). Six moves became a table; the two quoted examples stay in English as in production.

Cover: Implicit enabled (`disable-model-invocation` not set in domain-modeling). Verified caller named: /grill-with-docs (manual only, calls Skill for grilling + domain-modeling).

Untested: real Safari/Firefox, real phones, screen readers. Chromium only, reduced motion for grids; motion sampled for tokens on hops.
