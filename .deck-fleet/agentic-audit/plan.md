# Plan: agentic-audit deck (rebuild)

Base: test-automation pilot player (read-only alternative, approval-style gates). Frames reused: `chat`, `term`, `edit`, `web`. Two new frames added to `screenFor`: `tier` (finding tiers) and `score` (axis score bars), both inside an "Informe / Report" window.

`disable-model-invocation` is not set in SKILL.md, so the cover's Implicit state is enabled. No other skill calls agentic-audit (checked README, AGENTS.md, skills.sh.json), so the implicit line names no caller.

## Cover (section 2.1)
- Explicit: `/agentic-audit demo-shop` (Claude Code, OpenCode), `$agentic-audit demo-shop` (Codex), `/skill:agentic-audit demo-shop` (Pi).
- Implicit: "Audita el repo demo-shop de una estudiante y dame un puntaje por eje" / "Audit the demo-shop repo of a student and give me a score per axis". Same on every host.

## Entry routes
Direct request from a person (own, student, teammate repo). The target repo is the evidence source, not a caller.

## Phases (4)
| # | Phase | SKILL phases | Tools touched | Carried objects |
|---|---|---|---|---|
| 1 | Resolver | 0 + 1 | Chat, Terminal, Editor (rubric) | demo-shop, scratch clone, rubric |
| 2 | Evidencia | 2 + 3 | Terminal (git, find, grep), Editor (.context, project.yaml), Browser (playwright-cli) | commits, ADR, CI absence, measures |
| 3 | Verificar | 4 | Terminal (measure), Report (tiers) | overflow chain, finding tiers |
| 4 | Entregar | 5 + 6 + re-audits | Report (score), Editor (template), Terminal (loopback), Chat | 3.7 / 5, report.html |

Scenes: P1 Modo (chat), Registro (chat), Clonado (term), Estándar (edit). P2 Historia (term), Contexto (edit), Pruebas y CI (term), Superficie viva (web). P3 Medir (term), Niveles (tier). P4 Puntaje (score), Informe (edit), Verificar informe (term), Entrega (chat), Combinaciones (chat). Each phase ends with a 3-question checkpoint. 26 slides.

## Coverage (production topic → phase → Detail topic), as built
Phases built: 1 Resolver (SKILL phase 0), 2 Reunir (1, 2, 3), 3 Verificar (4), 4 Entregar (5, 6, re-audits). 26 slides.
| Production topic | Phase | Detail |
|---|---|---|
| Portada (lede, MIT, invocation, install) | 1 | doc1 Portada |
| Cuándo se usa | 1 | doc2 |
| Ejemplo de modo (subject, lens, mode line) | 1 | doc3 |
| Cómo funciona (seven phases, blind spots) | 2 | doc4 |
| Reglas (standard travels, read-only, two tiers, ask, measure) | 3 | doc5 |
| Ejes y puntaje (six axes, anchors) | 4 | doc6 |
| Qué produce y cierre (report, internal lens, related skills) | 4 | doc7 |
