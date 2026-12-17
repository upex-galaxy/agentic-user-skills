# Notes: playwright-profiles deck

## Files changed

- `skills/playwright-profiles/how-it-works.es.html` (rebuilt, 27 slides)
- `skills/playwright-profiles/how-it-works.en.html` (rebuilt, 27 slides)
- `.deck-fleet/playwright-profiles/` (plan, log, notes, feedback, delivery, grids). No README or index line changed.

## How it was built

The player, CSS, icons, `transfer`, map and `#reader` come from the approved `wake-on` deck of this repo (tuteo, neutral `Chat`), which is itself the pilot player. New: a `web` frame (browser page plus network row, copied from the sprint-testing pilot logic), a header counter split so the name can truncate, a `--len` title size, nowrap title bars. The deck data and the 11 Detail topics were written for this skill.

## Coverage

All 8 production slides map to Detail topics (doc1 to doc9). `cover.cjs` against the old decks reports only the old slide kickers ("Antes de abrir · 4 de 8" and similar) as unmatched text; every paragraph, list item, table cell and code block is present. Added from SKILL.md: doc2 "Cómo invocarla" (§2.1), doc10 "Procedimiento rápido" (the seven steps the production source line cited but did not show) and doc11 "Con otras skills" (callers and `/playwright-cli`).

| Phase | Slides | Detail topics |
|---|---|---|
| 1 Elegir | map, chat, terminal, checkpoint | La skill, Cómo invocarla, Tres lugares, Un perfil por cuenta |
| 2 Entrar | map, chat, terminal, chat, terminal, web, checkpoint | Confirma el acceso, Login humano |
| 3 Modo | map, web, terminal, editor, terminal, chat, checkpoint | Notas de arranque, Si headless queda bloqueado |
| 4 Entregar | map, chat, terminal, chat, chat, checkpoint | Entrega a workers, Procedimiento rápido, Con otras skills |

## Untested environments

- Only Chromium (Playwright). No Firefox, WebKit or real phone.
- Motion was sampled with `mid.cjs` at two hops; the rest of the pilot timing code is unchanged.
- The `playwright-cli` outputs in the terminal frames are illustrative and labelled `Ejemplo`/`Example`; they were not captured from a real run.
- `bun run lint:check` passed. No E2E suite was run.
