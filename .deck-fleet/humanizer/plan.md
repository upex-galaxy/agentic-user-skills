# Plan: humanizer deck (rebuild on the pilot player)

Source: `skills/humanizer/SKILL.md` (74 lines, no `disable-model-invocation`, so the Implicit state is enabled). No references, scripts or evals; `agents/openai.yaml` holds the display name only.

## Phases (3)
| # | Phase | Tools | Carried object |
|---|---|---|---|
| 1 | Detectar | chat (request, language and tone), editor (scan of a draft, rule ids) | `borrador.md` / draft |
| 2 | Reescribir | editor (line by line rewrite), diff (dense sentence, rule 33) | `note.md` |
| 3 | Entregar | editor (clean final text), chat (hand back to callers) | clean text |

Early exit: text with no pattern comes back unchanged (said in a caption). Spanish owner rules apply inside phase 2.

## Cover
Explicit: Claude Code `/humanizer README.md`, Codex `$humanizer README.md`, OpenCode `/humanizer README.md`, Pi `/skill:humanizer README.md`. Implicit: "Limpia este borrador del README para que no suene a IA" (matches the description "Remove AI writing patterns from text"). Verified callers: `content-brief` (step 5), `technical-writing`, `show-me-your-work`; `explain` narration and `rsi-polisher` load its rules.

## Entry routes
Direct request (person edits or writes text); by other skills (content-brief, technical-writing, show-me-your-work, explain, rsi-polisher). Next skills: back to the caller (content-brief re-runs its checker after the pass).

## Coverage table (production topic to phase to Detail topic)
| Production slide | Phase | Detail topic |
|---|---|---|
| 1 Portada (what, source, license, install) | cover | Portada y fuente |
| 2 Cuando se activa | 1 | Cuándo se activa |
| 3 Cómo funciona (scan, rewrite, preserve; stable ids; one file) | 1 | Cómo funciona |
| 4 Los patrones (7 families) | 1 | Los patrones |
| 5 Ejemplos del propio skill | 2 | Ejemplos |
| 6 Reglas del dueño y dónde queda | 3 | Reglas y cierre |
