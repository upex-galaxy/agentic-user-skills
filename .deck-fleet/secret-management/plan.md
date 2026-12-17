# Plan: secret-management deck

## Skill facts
- `disable-model-invocation` not set: Implicit state is enabled.
- Callers verified in the repo: `wake-on` (its Slack token step sends the reader to this skill), `cli-accounts` (secret values, rotation and `.env` files are "not for" it and point here), `cli-expertise` (names it for `op`).
- Receivers: `claude-cloud` (the cloud environment itself), `cli-accounts` (which account).
- Human stops: sign in, approve prompt, create/share vault, paste value, revoke at provider.
- Conditional: CI only if the project has CI; cloud route only for cloud sessions; `mediakey` only on the owner's machine (not shown in the deck).

## Cover
- Explicit: `/secret-management rotate DB_PASSWORD` (Claude Code, OpenCode), `$secret-management rotate DB_PASSWORD` (Codex), `/skill:secret-management rotate DB_PASSWORD` (Pi).
- Implicit: "Rota la clave DB_PASSWORD de demo-api, la pegué por error en un chat" / "Rotate the DB_PASSWORD key of demo-api, I pasted it by mistake in a chat". Line: the agent matches the skill description; wake-on also reaches it this way.

## Entry routes (slide 2)
Direct: person pastes a value, asks for setup, rotation, CI or cloud secrets. Indirect: `wake-on` (Slack token) and `cli-accounts` hand secret work over.

## Folder tree (slide 3)
secret-management/ → SKILL.md, references/ (8 files, "Ver archivos"), scripts/ (scan-plaintext.sh), LICENSE (the two deck files are not a node).

## Phases (4)
| # | Phase | Tools | Carried object |
|---|---|---|---|
| 1 | Detect | Chat, Terminal, VS Code | `file:KEY` |
| 2 | Set up | Chat, 1Password, VS Code, Terminal | `op://demo-dev` |
| 3 | Rotate | Chat, 1Password, Terminal | `demo-ci` token name |
| 4 | Share | GitHub, Claude cloud, Chat | `OP_SERVICE_…` token reference |

Each phase ends with a 3-question checkpoint. Frames: chat, term, edit (existing), plus two new frames authored on existing CSS classes: `vault` (1Password item, value always concealed) and `settings` (GitHub repo secrets / Claude cloud environment).

## Coverage (production topic → phase → Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Cover: intro, install, source | 1 | Portada |
| Cuándo (situations) | 1 | Cuándo hay un secreto cerca |
| Reglas | 1 | Reglas que siempre cumple |
| Cómo funciona (which reference) | 2 | Carga solo el archivo que necesitas |
| Comprueba un secreto sin verlo | 2 | Comprueba sin verlo |
| (skill: human steps, hand-off) | 2 | Pasos humanos |
| (skill: rotate, cache) | 3 | Rotar y caché del agente |
| (skill: CI, cloud) | 4 | CI y sesiones en la nube |
| Límites | 4 | Lo que no protege |
| Este deck | 4 | Este deck (path replaced, CONFLICT) |
