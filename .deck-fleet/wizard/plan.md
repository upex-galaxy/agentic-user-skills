# Plan: wizard deck

Source: `skills/wizard/` (SKILL.md, template.sh, agents/openai.yaml). No `disable-model-invocation`, so Implicit stays enabled. Verified caller: none (no skill in this repo calls `wizard`); entry routes are a person and an unattended run whose launcher passes on the run command.

## Phases (4, same IDs in ES and EN)

| # | Phase | Tools touched | Carried objects |
|---|-------|---------------|-----------------|
| 0 | Scope (Acotar) | Chat, Terminal | `/wizard` request, stage list |
| 1 | Map (Mapear) | Browser (third-party dashboard), Chat | Dashboard path, "no source, out" |
| 2 | Author (Escribir) | Terminal, Editor | `setup-stripe.sh`, stage code |
| 3 | Verify and hand off (Verificar) | Terminal, Chat, Terminal (person runs it) | run command, `.env` and CI secret |

Slides: cover, invocation, folder, then per phase a map, tool slides and a checkpoint (3 questions each).

## Cover

- Explicit: `/wizard configurar Stripe para dev y CI` (Claude Code, OpenCode), `$wizard ...` (Codex), `/skill:wizard ...` (Pi), keyed by host name.
- Implicit: "Necesito una guía paso a paso para configurar Stripe y los secretos de CI" (matches the description: credentials, CI secrets). Via line: no verified caller, so it only says the agent recognizes the request from the description.

## Entry routes and next

Entries: person (direct or implicit), unattended run (SKILL.md: narrowest reading, run command in the report). Next: the person runs the script; `secret-management` complements when values must not live in a plain `.env`.

## Coverage (production topic → phase → Detail topic)

| Production slide | Phase | Detail topic |
|---|---|---|
| 1 Cover | 0 | Portada |
| 2 When it triggers | 0 | Cuándo se activa |
| (new, §2.1) | 0 | Cómo invocarla |
| 3 How it works | 1 | Cómo funciona |
| 4 Example | 2 | Ejemplo |
| 5 Rules | 2 | Reglas |
| 6 Output | 3 | Salida |
