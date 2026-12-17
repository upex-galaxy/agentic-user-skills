# Plan: technical-writing deck

Kind: rebuild on the pilot player. Skill has no `disable-model-invocation`, so Implicit stays enabled. No other skill in this repo calls it (searched: only README, AGENTS, plugin.json, skills.sh.json name it); it calls `humanizer`.

## Phases (4) and tools

| # | Phase | Tools | Carried object |
|---|---|---|---|
| 0 | Elegir el modo / Pick the mode | Chat, VS Code | README.md |
| 1 | Escribir al lector / Write to the reader | VS Code | README.md |
| 2 | Una sola lectura / One reading | VS Code diff, Chat (humanizer) | budget.md, README.md |
| 3 | Verificar y entregar / Verify and deliver | Terminal, GitHub, Chat | Conteo: 42, docs/budget, README.md |

Slides: 20 (cover, origin, folder, then map + tool slides + checkpoint per phase). Map indexes 3, 7, 11, 15.

## Cover

- Explicit: Claude Code `/technical-writing review README.md`, Codex `$technical-writing review README.md`, OpenCode `/technical-writing review README.md`, Pi `/skill:technical-writing review README.md`.
- Implicit (same on every host): a plain sentence that matches the description ("Rewrite the budget.mjs section of README.md so it reads clearly the first time"). Via line: recognized from the description; no other skill calls it.

## Entry routes and next skills

- Direct: a person asks for a doc, RFC, README, PR description or commit message.
- Implicit: agent loads it from the description. Existing text (draft, diff) is input, not a caller.
- Next: `humanizer` (called for every doc it touches).
- Out of scope: product UI strings (stop, product copy guidelines).

## Coverage (production topic → phase → Details topic)

| Production topic | Phase | Details topic |
|---|---|---|
| Cover (purpose, source, license, invocation, install) | 0 | Portada |
| Cuándo se activa (three rules, activates on, not applicable) | 0 | Cuándo se activa |
| Capa 1 Diátaxis (four modes, do not mix) | 0 | Capa 1 · Diátaxis |
| Cuatro capas (Google style, STE, Global English) | 1 | Las cuatro capas |
| Antes y después (worked example) | 2 | Antes y después |
| Cierre (humanizer, PRs and commits, deck location) | 3 | Voz, PRs y relacionadas |
