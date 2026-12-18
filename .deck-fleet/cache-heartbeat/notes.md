# notes: cache-heartbeat

Files changed
- `skills/cache-heartbeat/how-it-works.es.html` (new)
- `skills/cache-heartbeat/how-it-works.en.html` (new)
- `.deck-fleet/cache-heartbeat/*` (plan, log, notes, feedback, grids, delivery marker; the conductor removes it before merge)

Method
- Base: the approved `wake-on` deck of this repo (already tuteo, neutral Chat, lessons 1 to 39), with data swapped. ES and EN were generated from one data structure, so slide order, phase ids, reveal counts and correct answers are identical (review.cjs parity true: 24 slides, same kinds and phases).
- Shape: 24 slides, 4 phases (Preparar, Esperar, Latir, Medir), 4 checkpoints of 3 questions, 14 Detail topics (6, 3, 2, 3 per phase).
- Windows: Terminal, VS Code (settings.json), Claude Code session (cache clock), Chat (companion skills).
- Cover: Explicit prompts keyed by host (Claude Code and OpenCode `/`, Codex `$`, Pi `/skill:`), Implicit sentence matches the `description`, verified caller named: `/wake-sessions`. SKILL.md has no `disable-model-invocation`, so Implicit is enabled.

Coverage (source to Detail topic)
| Source | Topic |
|---|---|
| SKILL.md intro (1 h cache, 2x vs 0.1x, 500k example, 50 min ping) | 1 Qué es y por qué |
| Commands, second profile | 2 Comandos |
| How it works (three hooks, asyncRewake, checks) | 3 Los tres hooks, 10 Antes de cada ping |
| State and settings, latido migration | 4 Estado y archivos, 9 El registro |
| Rules for the agent | 5 Reglas para el agente |
| Compatibility | 6 Dónde corre |
| Never pings list | 7 Cuándo nunca late |
| Variables table | 8 Variables |
| With idle compaction and auto-compact | 11 Con compactación en reposo |
| Measure | 12 Medir |
| references/sources.md | 13 Fuentes y números |
| session-rescue lifecycle table | 14 Con otras skills |

Every Detail topic is written from the skill sources (there was no production deck). Example ids, folders, times and token counts are fictional and labelled `EJEMPLO` / `EXAMPLE`; the 54k context, 275 written tokens and 4 output tokens come from the measurement in sources.md.

Untested
- Real devices and browsers other than Chromium; Windows (the skill documents none).
- The `Pi` logo button and prompt were checked by typed text, not on a real Pi.
- The deck was not opened under `prefers-reduced-motion: no-preference` for every hop by eye; `hop.cjs` and `mid.cjs` were used for the hop checks (ES, 390 for three hops).
- Grids show the last reveal of each slide in dark theme; light theme was inspected on selected slides at 768 and 1440 only.
