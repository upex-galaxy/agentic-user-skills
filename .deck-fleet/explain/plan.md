# Plan: explain deck

Base: test-automation pilot player (copied, not reinvented). Spanish register: tuteo, no opening ¿ ¡. Window title `Chat` (neutral, lesson 17).

## Cover (§2.1)
- Explicit, keyed by host: Claude Code `/explain how the checkout works`, Codex `$explain ...`, OpenCode `/explain ...`, Pi `/skill:explain ...` (ES: `cómo funciona el checkout`). Highlighted token `checkout` (found per prompt).
- Implicit: "Explain how the checkout works in an animated video" (ES "Explícame cómo funciona el checkout en un video animado"). Note: the agent recognizes it from the description; no skill in this repository calls `explain` by name, so none is named.
- `disable-model-invocation` is not set in SKILL.md: Implicit stays enabled.

## Entry routes
Direct (person: topic, PR, document, lesson with voice, release demo; not for text, slides, static diagram). By assignment (coordinator or non-interactive run: skips the question, uses request, stored preferences, defaults). A release-demo PR flow reads `delivery.json` (downstream, not a caller).

## Phases (5) and tools
| # | Phase | Tools (frames) | Carried object |
|---|---|---|---|
| 0 | Preparar | chat (request), terminal (setup check), chat (preferences) | `checkout` |
| 1 | Escribir | terminal (`new`, `voice plan`), editor (`scene.js`), editor (pieces) | `scene.js` |
| 2 | Comprobar | terminal (build, check, fix), viewer (stills and sheet, new frame) | `check 0` / `sheet.png` |
| 3 | Exportar | terminal (export), player (HTML preview, new frame), chat (delivery) | `checkout.mp4` |
| 4 | Demo de release | terminal (record, demo, pack), terminal (verifier gate), chat (delivery, receipt) | `demo.json` / `delivery.json` |

Phase 4 is the side route for a release demo; it reuses phases 2 and 3 and ends with who uses the results (PR flow reads the receipt) and combinations. Checkpoint after each phase (3 questions).

## Coverage (production topic -> phase -> Detail topic)
| Production topic | Phase | Detail topic |
|---|---|---|
| Portada (what it is, MIT, installs) | 0 | Portada |
| Cuándo (table situations) | 0 | Cuándo usarla |
| Preferencias (4-level table) | 0 | Preferencias |
| Primer paso (command, requirements) | 0 | Primer paso y requisitos |
| Flujo (five commands, ~/explainers) | 1 | Flujo de comandos |
| Piezas (13 families) | 1 | Piezas |
| Estilos y audio | 1 | Estilos y audio |
| Flujo (steps between check and export) | 2 | Verificar la escena |
| Flujo (export, deliver) | 3 | Exportar y entregar |
| Demo de release | 4 | Demo de release |
