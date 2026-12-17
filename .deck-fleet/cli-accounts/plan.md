# Plan: cli-accounts deck (rebuild)

Base: `test-automation` pilot player, data replaced. Frames reused: `chat`, `term`, `edit` (no new frame).
`disable-model-invocation` is not set, so the cover's Implicit state is enabled. Verified caller: `wake-sessions` (its routing table sends "which account a folder uses" here). `cli-expertise` and `secret-management` are neighbours that defer to it, not callers.

## Phases (4)

| # | Phase | Subtitle | Tools | Carried object |
|---|---|---|---|---|
| 1 | Preparar | Rutas y perfil | Chat, Terminal, VS Code | `acme-api`, `audit --config`, `.envrc` |
| 2 | Revisar | Auditoría y cuentas | Terminal, Chat | `acme-api`, `ok / FAIL`, `acme-dev` |
| 3 | Añadir | CLI o repo nuevo | Terminal, Chat, VS Code | `GH_CONFIG_DIR`, `credenciales` |
| 4 | Cuidar | Trampas y nube | Terminal, VS Code, Chat | `CLAUDE_CONFIG_DIR`, informe |

Early exit: a "wrong account" request skips phase 1 and starts at phase 2 (shown in the phase-1 chat slide).

## Cover
- Explicit: `/cli-accounts review the account of acme-api` (Claude Code, OpenCode), `$cli-accounts ...` (Codex), `/skill:cli-accounts ...` (Pi). Keyed by host name.
- Implicit: "gh used my personal account in acme-api, check which account that folder uses" (matches the description triggers). Line: recognized from the description; `wake-sessions` routes the question here.

## Entry routes / next skills
Person (direct) and another skill (`wake-sessions`). Next/neighbour: `claude-cloud` (environments, launching, Playwright login), `secret-management` (values), `cli-expertise` (learn a CLI's flags).

## Slides (25)
cover, invocation, folder tree, then per phase: map, tool slides, checkpoint.
P1: chat Pedido, term Configuración, edit Perfil de trabajo, quiz. P2: term Auditoría, term Cuenta real, chat Informe, quiz. P3: term Variable del CLI, chat Permiso, edit Perfil con la variable, term Repo de trabajo, quiz. P4: term Proceso viejo, term Nube, edit Perfil anidado, chat Entrega, quiz.

## Coverage (production topic -> phase -> Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Cover (purpose, MIT, install line) | 1 | Portada |
| When (3 triggers, not-for) | 1 | Cuándo usarla |
| How it works (personal / work / no switching) | 1 | La carpeta elige |
| Setup (config file, keys, layout) | 1 | Preparación |
| (new, SKILL.md) first run, direnv, Layout table | 1 | Primera vez |
| (new, §2.1) invocation forms per host | 1 | Cómo se invoca |
| Audit (audit.sh, names only, done when) | 2 | Auditoría |
| (new, SKILL.md Review) direnv exec per folder, cloud report | 2 | Dos carpetas, dos cuentas |
| (new, SKILL.md Add a CLI) 5 steps | 3 | Añadir un CLI |
| (new, SKILL.md Add a work repo) | 3 | Añadir un repo de trabajo |
| Safety (old variables, credentials, unattended) | 4 | Cuidado con el proceso |
| (new, SKILL.md Traps) 9 traps | 4 | Trampas |
| (new, SKILL.md Cloud sessions) | 4 | Sesiones en la nube |
| (new, SKILL.md unattended + combinations) | 4 | Sin nadie delante |
| "This deck" path line | 4 | Cuidado con el proceso (path replaced, CONFLICT) |
