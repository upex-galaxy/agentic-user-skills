# Plan: playwright-profiles deck

Base player: the approved `wake-on` deck of this repo (tuteo, neutral `Chat`), itself on the pilot player. New tool frame: `web` (copied from the sprint-testing pilot) for the anti-bot page and the role check. No caller needs `disable-model-invocation`: the SKILL.md sets none, so Implicit is enabled.

## Phases (4) and tools

| # | Phase | Tools | Carried objects |
|---|---|---|---|
| 1 | Elegir (three places, one profile) | Chat, Terminal | `shop-staging-qa`, `profile path` |
| 2 | Entrar (access, human login, role) | Chat, Terminal, Browser | `qa role`, `headed login`, `session closed`, `role: QA` |
| 3 | Modo (note, blocks) | Browser, Terminal, VS Code, Chat | `HTTP 403`, `headed`, `launch note`, `note: headed` |
| 4 | Entregar (workers, report, skills) | Chat, Terminal | `worker brief`, `worker-a`, `report`, `playwright-cli` |

27 slides: cover, origin, folder, then per phase a map, its scenes and a checkpoint of three questions.

## Cover (§2.1)

- Explicit: `/playwright-profiles revisa el checkout en shop-staging con la cuenta qa` (Claude Code, OpenCode), `$playwright-profiles ...` (Codex), `/skill:playwright-profiles ...` (Pi). Prompts are keyed by host name.
- Implicit: "Revisa el checkout en shop-staging con la cuenta qa y mantén el login entre ejecuciones de playwright-cli", one sentence for every host, with the line that says the agent matches the description and that `/claude-cloud` can also load it.

## Entry routes and next skills

- Person (direct request, or any task with a signed-in account). Another skill: `/claude-cloud` (references/configure-environment.md loads it), `/codex-cloud` and `/antigravity-cloud` (their setup asks for a dedicated profile with this skill). Upstream: none; `/playwright-cli` supplies the command syntax and stays the vendor source.
- Next: `/playwright-cli` (commands, session and storage-state references).

## Coverage table (production topic → phase → Detail topic)

| Production slide | Phase | Detail topic |
|---|---|---|
| 1 Cover (what it is) | 1 | doc1 La skill |
| (new, §2.1) | 1 | doc2 Cómo invocarla |
| 2 Three locations | 1 | doc3 Tres lugares |
| 3 One profile per account | 1 | doc4 Un perfil por cuenta, entorno y rol |
| 4 Confirm access | 2 | doc5 Confirma el acceso y aíslalo |
| 5 Human login | 2 | doc6 Login humano |
| 6 Launch notes | 3 | doc7 Notas de arranque |
| 7 Blocks | 3 | doc8 Si headless queda bloqueado |
| 8 Handoff to workers | 4 | doc9 Entrega a workers |
| 8 Source line "Quick procedure" | 4 | doc10 Procedimiento rápido |
| SKILL.md last paragraph + callers | 4 | doc11 Con otras skills |
