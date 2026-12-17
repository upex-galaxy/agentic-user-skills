# Plan: recursive-self-improvement deck

Skill: audits a session that used skills, assigns each failure to skill / model / intent / environment, keeps a recurrence ledger, proposes fixes that a person approves at three gates. `disable-model-invocation` is not set, so the cover shows both Explicit and Implicit.

## Cover (section 2.1)
- Explicit: `/recursive-self-improvement explain` (Claude Code, OpenCode), `$recursive-self-improvement explain` (Codex), `/skill:recursive-self-improvement explain` (Pi). `explain` is a fictional skill name under audit.
- Implicit: "Mejora la skill explain: la sesión falló dos veces y quiero saber de quién fue la culpa" (EN twin). The line under it names the verified caller: a repo that opts in with two lines in its `AGENTS.md` ("If this session loaded a skill, run recursive-self-improvement before reporting done").

## Entry routes
Direct (person asks to improve a skill, or closes a session that used skills); repo opt-in line in `AGENTS.md`. Neighbour, not caller: `retro`. Called by the skill: `grilling` (gate 1 question style), `skill-creator` tests, `writing-for-agents`, `humanizer` (through `rsi-polisher`).

## Phases (4), tools, carried objects
| # | Phase | Tools | Cargo |
|---|---|---|---|
| 1 | Puntuar | Chat, Terminal (`rsi.py scan`), Chat (N1) | explain, transcript id |
| 2 | Atribuir | Editor (brief), Terminal (`brief-check`), Editor (rubric), Terminal (`ledger add`) | brief, E1, finding id |
| 3 | Aprobar | Chat (gate 1), Terminal (`candidate`), Editor (polisher), Diff (gate 2) | hallazgo, candidato, diff |
| 4 | Aplicar | Chat (gate 2/3), Terminal (`apply`, `rollback`), Terminal (`ledger measure`), Chat (report) | respaldo, ledger |

Early exits: N0 `none`, N1 `none` (stop, "nothing for now"), gate false (logged, no edit), nobody at the keyboard (stop before any candidate, findings in `~/.rsi/pending/`), person stops at gate 2.

## Coverage (production topic -> phase -> Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Portada (install, license) | 1 | Portada |
| Por que existe | 1 | Por que existe |
| Cuando corre (N0/N1/N2, AGENTS.md lines) | 1 | Cuando corre |
| Resumen: como se invoca + state | 1 | Como se invoca |
| Atribucion (4 culprits, verdict table) | 2 | Atribucion |
| Evidencia (brief, quotes, ledger, gate) | 2 | Evidencia |
| Arreglo: gates + polisher | 3 | Pulidor y compuertas |
| Arreglo: backup and rollback | 4 | Respaldo y reversa |
| Resumen: three ideas | 4 | Tres ideas |
