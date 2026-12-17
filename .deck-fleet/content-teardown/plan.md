# Plan · content-teardown deck

Skill: `content-teardown` (no `disable-model-invocation`, so Implicit is enabled). Python 3 script, tools `yt-dlp`, `ffmpeg`, `gallery-dl`, `whisper-cli`, `earshot`, the `watch` skill, `playwright-cli`. No verified caller in the repo: the implicit line names none.

## Phases (4)
| # | Phase | Tools | Carried object |
| - | ----- | ----- | -------------- |
| 1 | Preparar (check tools, ask the levels) | Terminal, Chat | `yt-dlp`, `transcript` |
| 2 | Extraer (run the script, Instagram carousel login) | Terminal, Browser | link, `ok:false` |
| 3 | Leer (open the layers) | Editor, Chat | `transcript.md`, slides |
| 4 | Usar (document, content, repo advice) | Chat, Editor | `.md` in the repo |

## Cover prompts (§2.1)
- Explicit: `/content-teardown <link> --levels meta,transcript`... kept as `/content-teardown https://example.test/v/demo42` for every host (Codex `$content-teardown`, Pi `/skill:content-teardown`).
- Implicit: "Transcribe este reel y dime las ideas clave: https://example.test/v/demo42". Line: the agent recognizes it from the description; no verified caller is named.

## Entry routes
Person with one or several links (video, reel, short, carousel, post); a bare link means `transcript`. Next skills: a content skill of the host repo, `humanizer`, the `watch` skill (frames), `playwright-cli` (carousels).

## Slides (28)
open: cover, invocation, folder (3) · Preparar: map, Requisitos (term), Niveles (chat), checkpoint · Extraer: map, Una línea por enlace (term), Lote mixto (term), Fallos (term), Login de Instagram (web), Carrusel (term), checkpoint · Leer: map, Capas de video (edit), Frames y sonido (edit), Láminas (chat), Datos de terceros (chat), checkpoint · Usar: map, Destino (chat), Documento (edit), Contenido y mejora (chat), Guardar y aprender (edit), Combinaciones (chat), checkpoint.

## Coverage (production topic → phase → Detail topic)
| Production topic | Phase | Detail topic |
| --- | --- | --- |
| Cover (invocation, install, MIT) | 1 | Portada |
| Cuándo se usa (entradas, detección) | 1 | Cuándo se usa |
| Niveles (table) | 1 | Niveles |
| Flujo (6 nodes) | 1-4 | Flujo |
| Carruseles de Instagram (4 cards) | 2 | Carruseles de Instagram |
| Requisitos (tool table, rules, self-check) | 1 | Requisitos y reglas |
| SKILL.md extras not in the old deck: run options, use in the project, gotchas feed | 2-4 | Ejecución · Uso en el proyecto · Gotchas |

## Conflicts known up front
- Old Requisitos slide gives a path of the owner's machine for the deck (`~/.agents/skills/...`): replaced by "next to SKILL.md" (lesson 16).
