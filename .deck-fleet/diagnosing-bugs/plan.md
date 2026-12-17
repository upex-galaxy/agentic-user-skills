# Plan: diagnosing-bugs deck

Kind: rebuild on the pilot player. Repository: agentic-user-skills. Spanish with tuteo, no opening ¿ or ¡.

## Invocation (cover)
- `SKILL.md` has no `disable-model-invocation`, so Implicit stays enabled.
- Explicit: `/diagnosing-bugs Exportar pierde la última fila del CSV` (Codex `$diagnosing-bugs`, Pi `/skill:diagnosing-bugs`).
- Implicit: a plain sentence that matches the description ("something is broken, throwing, failing or slow"). No verified caller among the other skills (searched the repo), so the line says other skills can trigger it the same way, without naming one.

## Entry routes
- Person: reports something broken, failing or slow.
- Worker, scheduled routine or subagent with nobody at the keyboard (stated in SKILL.md, `Unattended` lines). Next skills: none verified in the repo; no chaining is claimed.

## Folder tree
`diagnosing-bugs/` → `SKILL.md`, `scripts/` (`hitl-loop.template.sh`), `agents/` (`openai.yaml`), `LICENSE`. No references folder, so no file list dialog.

## Phases (4, to reuse the pilot map and CSS)
| ID | Phase | Skill phases | Tools | Carried objects | Output |
|---|---|---|---|---|---|
| 0 | Loop | Redact, 1 Build a feedback loop, 2 Reproduce + minimise | Chat, Terminal, Editor | symptom, command, repro.test.ts | one red-capable command, minimal repro |
| 1 | Hipótesis / Hypotheses | 3 Hypothesise | Chat, Editor, Terminal (unattended) | ranked list | 3-5 falsifiable hypotheses, shown to the user |
| 2 | Instrumentar / Instrument | 4 Instrument | Terminal, Editor (diff) | prediction H1, tag DEBUG-a4f2 | one probe per prediction |
| 3 | Arreglar / Fix | 5 Fix + regression test, 6 Cleanup | Terminal, Editor, Chat | failing test, fix, commit | regression test (or no-seam finding), clean tree, hypothesis in the commit |

Early exits: no loop possible → stop at Phase 1 with the report (what was tried + three requests). Unattended run skips the HITL rung. No correct seam → the finding is the result.

## Coverage (production topic → phase → Detail topic)
| Production slide | Phase | Detail topic |
|---|---|---|
| 1 Portada | 0 | Portada |
| 2 Cuándo se activa | 0 | Cuándo se activa |
| 3 Las seis fases | 0 | Las seis fases |
| 4 Fase 1 | 0 | Fase 1 · el loop |
| 5 Ejemplo (hitl script) | 0 | Ejemplo · script con una persona |
| 5 Ejemplo (hypothesis format) | 1 | Formato de hipótesis |
| 6 Reglas · Redacta primero | 0 | Redacta primero |
| 6 Reglas · 3 a 5 hipótesis | 1 | Reglas de hipótesis |
| 6 Reglas · Una variable, Logs, Rendimiento | 2 | Reglas de instrumentación |
| 6 Reglas · Test en el seam | 3 | Test en el seam correcto |
| 7 Cierre | 3 | Cierre y limpieza |
