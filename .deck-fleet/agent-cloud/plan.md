# Plan: agent-cloud deck (new deck, second wave)

Source: `skills/agent-cloud/SKILL.md` only (36 lines: a router with a table, four pick rules and an "Always" block; no references, scripts or evals).
Base: the approved `claude-cloud` deck of this repo (branch `docs/deck-claude-cloud`: neutral Chat, tuteo, lessons applied), rebuilt from one ES/EN data file with asserted substitutions.

## Phases (4)
| # | Phase | Tools | Carried object |
|---|---|---|---|
| 1 | Comparar | chat, new `compare` frame (SKILL.md table, one row per Next, three clouds side by side) | DEMO-42 |
| 2 | Elegir | term (`claude --cloud`, `agy usage`, `agy --remote-agent`), chat | DEMO-42 |
| 3 | Proteger | cloud frame (GitHub authorization, app name parametrized), chat | demo-repo, dev only |
| 4 | Derivar | chat x3 (skill handoff, second opinion, limits and local fleet) | claude-cloud, 2 nubes |

Checkpoint after each phase, three questions each, correct answers varied (A, B, C).

## Cover
- Explicit: `/agent-cloud`, Codex `$agent-cloud`, OpenCode `/agent-cloud`, Pi `/skill:agent-cloud`, fictional argument DEMO-42 (keyed by host name).
- Implicit sentence matches the description ("task should run in the cloud and more than one is set up"). Caller named: `/codex-cloud` and `/antigravity-cloud` send "which cloud" questions here (their "Not for" lines). `disable-model-invocation` is not set, so Implicit stays enabled.

## Entry routes and next skills
- Entry: direct request; implicit by description; redirect from codex-cloud and antigravity-cloud.
- Next: claude-cloud, codex-cloud, antigravity-cloud (run it), agent-orchestration (local fleet, "Not for").

## Folder tree
`agent-cloud/` → `SKILL.md`, `how-it-works.es.html`, `how-it-works.en.html`. No scripts, so the "Ver archivos" dialog of the base deck is removed.

## Coverage (SKILL.md section → phase → Detail topic)
| Source | Phase | Detail topic |
|---|---|---|
| frontmatter (description, triggers, Not for) | 1 | 2 Invocación |
| intro + table, 9 rows | 1 | 3 Las tres nubes |
| Pick 1, 2, 3 | 2 | 4 Reglas para elegir |
| Pick 4 (two clouds agree) | 4 | 6 Derivar |
| Always for all three (heavy output, GitHub scope, token readable) | 3 | 5 Siempre, en las tres |
| Figures from 2026-12-07, Not verified | 4 | 7 Cifras y límites |
