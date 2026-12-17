# Notes: to-questionnaire deck

- Files changed: `skills/to-questionnaire/how-it-works.es.html`, `skills/to-questionnaire/how-it-works.en.html` (rebuilt), and this folder.
- Base: the approved `wake-on` deck of this repository (same player, tuteo). 19 slides, 4 phases (Destinatario, Necesidad, Escribir, Entregar), 4 checkpoints of 3 questions, tools Chat, VS Code and Terminal.
- Coverage: all six production slides map to Detail topics (see `plan.md`); the third card of the old "Qué produce" slide became its own topic (Sin nadie al teclado) in phase 0, where that route appears.
- Verified: ES/EN parity (19 slides, kinds, phases), no page errors, no external requests, pane area 0.55 at 1440 (min font 16.7 px), phone hops move the token 100 px between 0.9 s and 2.0 s with no ellipsis, every cover logo in Explicit, Codex then Implicit then Explicit, in both languages. `bun run lint:check` passes.
- Not tested: real Firefox/Safari, reduced-motion hops sampled only through still frames, light theme only spot-checked (es 390).
