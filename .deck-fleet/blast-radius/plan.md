# Plan: blast-radius deck (rebuild on the pilot player)

Source: `skills/blast-radius/SKILL.md` (54 lines, no `disable-model-invocation`, so Implicit stays enabled). Spanish uses tuteo, no opening ¿ or ¡.

## Phases (4)

| # | Phase | Tools | Carried objects |
|---|---|---|---|
| 0 | Leer / Read | Terminal (diff, log, `gh pr view`), VS Code diff | PR #88, cache.ts |
| 1 | Elegir el hecho / Pick the fact | Chat (fact, certainty ladder) | Hecho |
| 2 | Buscar / Search | Terminal (grep and its limits), VS Code (pinned version, local patch, library source), Chat (risks) | cache-lib, Riesgos |
| 3 | Probar / Prove | VS Code (proof script), Terminal (run), Chat (many models), Report window (the five-part writeup), Chat (/humanizer) | prune.proof.ts, Informe |

Slides: cover, invocation, folder, 4 maps, 12 tool scenes, 4 checkpoints (3 questions each) = 23.

## Cover
- Explicit: `/blast-radius PR #88` (Claude Code, OpenCode), `$blast-radius PR #88` (Codex), `/skill:blast-radius PR #88` (Pi).
- Implicit: a plain sentence matching the description ("what could this change break"). No verified caller exists in this repo, so the note names none.

## Entry routes and next skills
- Entry: a person asks what a change could break; a small diff the person does not trust. No other skill calls it (grep of the repo).
- Next: `/humanizer` (named in SKILL.md) before anything goes public.

## Coverage (production topic → phase → Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Cover: purpose, source, invocation, install | 0 | Portada |
| When it triggers (use when, not the job, the problem) | 0 | Cuándo se activa |
| Six steps | 0 | Los seis pasos |
| Five levels of certainty | 1 | Cinco niveles de certeza |
| Honesty about every risk | 2 | Honestidad sobre cada riesgo |
| What it hands back, related humanizer | 3 | Qué entrega |
