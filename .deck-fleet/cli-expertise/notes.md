# Notes: cli-expertise deck

Files changed: `skills/cli-expertise/how-it-works.es.html`, `skills/cli-expertise/how-it-works.en.html` (both rebuilt; built from the approved `wake-on` deck of this repo, data replaced).

Coverage: every production topic is in a Detail topic (Qué es, Cuándo se usa, Baja un nivel a la vez, Dónde está la ayuda, Un comando falla, Antes de decir que no se puede), text copied as is, cards and the 4-node row restyled as `ref-card` and a table. Two topics are new (Cómo invocarla, Skills vecinas). The hidden `.notes` source lines of the old deck were not carried over (they were not visible).

Structure: 19 slides, 4 phases (Orientar, Bajar, Ejecutar, Concluir), 4 checkpoints of 3 questions. Fictional CLI `acme` 4.2.1 plus `oldtool`, labelled EJEMPLO.

Checks: review.cjs parity true, no page errors, 1440 area 0.55 and min font 16.7, 768 area 0.36, 390 area 0.40, min font 12, no hscroll, only the known `clip station`. Hop tokens at 390 and 768: no ellipsis, token moves 100+ px between 0.9 s and 2.0 s. `bun run lint:check` passes (after `bun install --frozen-lockfile`).

Untested: real Safari/Firefox, a real phone, forced-colors mode, screen readers. Reduced motion verified through the grids (captured with `reducedMotion: reduce`); motion-enabled hops sampled with mid.cjs and a token probe.
