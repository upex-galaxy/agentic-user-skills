# Plan: content-brief deck

Base: the approved `wake-on` deck of this repo (same player, tuteo, neutral `Chat`). Same slide order and data in ES and EN.

## Cover
- Explicit: `/content-brief la migración de demo-api para un reel` (Claude Code, OpenCode), `$content-brief ...` (Codex), `/skill:content-brief ...` (Pi). Keyed by host name.
- Implicit: "La migración de demo-api daría un buen reel: arma el documento fuente con cada número trazado a su origen". Same on every host. SKILL.md has no `disable-model-invocation`, so Implicit stays enabled. No other skill calls content-brief (grep of the repo: only README, AGENTS.md, skills.sh.json), so the note names no caller.

## Entry routes (slide 2)
Direct request from a person; implicit (a person finishes work and says it would make content). Upstream artifacts (PRs, decision logs, measurement reports, a repo) are inputs, not callers.

## Folder (slide 3)
SKILL.md, references/ (4 files, Ver archivos), scripts/ (check-content-doc.sh), agents/ (openai.yaml).

## Phases (4), tools, carried objects
| # | Phase | Tools | Slides | Carried objects |
|---|---|---|---|---|
| 1 | Delimitar | Chat, Terminal | intake reading, where the file goes (`git check-ignore`) | intake, ruta del brief |
| 2 | Investigar | Terminal, Subagente (chat), VS Code | read order (git log/status/wc), delegate to ONE subagent, labels + discrepancy + unverified | fact list, brief, informe |
| 3 | Redactar | VS Code, Terminal, Chat | summary + hooks, checker (FAIL then ok), humanizer pass, checker again | borrador.md, texto limpio |
| 4 | Entregar | Chat | the report, who receives the document | informe |
Each phase ends with a checkpoint of 3 questions.

## Decisions and stops
Intake asks only what cannot be inferred. Output path: user path, then `.session/content/` (checked with `git check-ignore`), then `~/content-briefs/`. Large source (more than ~10 files or ~50 KB) goes to ONE subagent. Checker FAIL blocks delivery until exit 0. Unmerged work is "in progress", never a result. A missing figure is `no data`.

## Coverage (production topic -> phase -> Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Cover, Cuándo se activa, Lo que no hace, El problema | 1 | Qué es |
| Cómo funciona (six steps + subagent) | 1 | Los seis pasos |
| Dónde queda, Idioma (Salida) + intake table (SKILL.md) | 1 | Entrada y destino |
| research protocol (references) | 2 | Orden de lectura |
| subagent brief (references) | 2 | Delegar la lectura |
| Ejemplo: Etiquetas | 2 | Etiquetas |
| Nada inventado, La evidencia puede corregir el pedido, discrepancias | 2 | Discrepancias y límites |
| document template (references), Salida: El documento, Material | 3 | Forma del documento |
| Limpieza de privacidad | 3 | Privacidad |
| Script verificador | 3 | El verificador |
| Relacionada (humanizer) | 3 | Pasada humanizer |
| Salida: El reporte | 4 | El informe |
| Relacionada, Este deck, Instala | 4 | Skills compañeras y deck |
