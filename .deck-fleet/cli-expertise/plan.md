# Plan: cli-expertise deck (rebuild on the presentation standard)

Base player: the approved `wake-on` deck of this repo (same repo conventions: tuteo, neutral `Chat`), itself a copy of the pilot player. Example CLI is fictional (`acme`, version 4.2.1), labelled EJEMPLO.

## Phases (4) and tools

| # | Phase | Tools | Carried object | Decision |
|---|---|---|---|---|
| 1 | Orientar | Chat (request, early exit when the exact command is given), Terminal (`--version`, `--help`) | `facturas marzo` / `March invoices` | explore or skip; which group fits |
| 2 | Bajar | Terminal (group, command help), Terminal solo (other help forms: `help <cmd>`, `man`, `help --all`, filtered help) | same | which flags return what is needed |
| 3 | Ejecutar | Terminal (unknown flag, back to that command's help, rerun, `--json --jq`) | same | ready-to-run check; recover from a failure |
| 4 | Concluir | Terminal (widen search across sibling help), Chat (bounded finding), Chat (companion skills) | `hallazgo` / `finding` | can it be done; what to report |

Slides (19): 0 cover, 1 invocation, 2 folder, 3 map, 4 chat, 5 term, 6 check, 7 map, 8 term, 9 term solo, 10 check, 11 map, 12 term, 13 check, 14 map, 15 term, 16 chat, 17 chat, 18 check.

## Cover prompts (section 2.1)

`disable-model-invocation` is not set in SKILL.md, so Implicit is enabled.
Explicit: Claude Code `/cli-expertise ...`, Codex `$cli-expertise ...`, OpenCode `/cli-expertise ...`, Pi `/skill:cli-expertise ...`.
Implicit (same on every host): a plain sentence matching the description. Verified callers: none (repo search finds the name only in README, AGENTS.md, skills.sh.json and its own folder), so the line says so.

## Entry routes and next skills

Entry: a person (names it or asks to learn a CLI), the agent itself (unknown flag failure, before concluding "cannot be done"). Neighbours, not callers: `cli-accounts` (which account), `secret-management` (secret values).

## Coverage (production topic -> phase -> Detail topic)

| Production slide | Phase | Detail topic |
|---|---|---|
| Portada (lede, license, invocation, install) | 1 | Qué es |
| Cuándo se usa | 1 | Cuándo se usa |
| Cómo funciona (4 nodes + ready check) | 2 | Baja un nivel a la vez |
| Dónde está la ayuda (table, keep help flag, free text, interactive) | 2 | Dónde está la ayuda |
| Cuando falla, card 1 (command fails) | 3 | Un comando falla |
| Cuando falla, card 2, report, deck location | 4 | Antes de decir que no se puede |
| (new, from section 2.1) | 1 | Cómo invocarla |
