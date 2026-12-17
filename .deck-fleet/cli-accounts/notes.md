# Notes: cli-accounts deck

## Files changed
- `skills/cli-accounts/how-it-works.es.html` (rebuilt, 25 slides)
- `skills/cli-accounts/how-it-works.en.html` (rebuilt, 25 slides)
- `.deck-fleet/cli-accounts/` (plan, log, evidence, feedback, delivery)

## Build
Pilot `test-automation` player copied; only data replaced (slides, phases, icons, cover prompts, tree, files dialog, Detail templates). Frames reused as is: `chat` (titled `Chat`), `term`, `edit`. Four phases: Preparar, Revisar, Añadir, Cuidar; three-question checkpoints. Explicit prompts keyed by host (Claude Code and OpenCode `/`, Codex `$`, Pi `/skill:`); Implicit enabled (no `disable-model-invocation`), names `wake-sessions` as verified caller.

## Coverage summary
All six production slides are copied as Detail topics (Portada, Cuándo usarla, La carpeta elige, Preparación, Auditoría, Cuidado con el proceso), text as is. Eight topics are new, written from the current SKILL.md and the standard: Primera vez, Cómo se invoca, Dos carpetas dos cuentas, Añadir un CLI, Añadir un repo de trabajo, Trampas, Sesiones en la nube, Sin nadie delante. Mapping table: `plan.md`.

## Verification (review tools)
ES/EN parity true (25 slides, same kinds and phases), no page errors, no external requests. Area 0.55 at 1440 (min font 16.7), 0.36 at 768 and 0.40 at 390 (min font 12); no hscroll; only the known `clip station` finding. All 8 tool hops print `From cargo To`; tokens never ellipsized at 390, 768, 1440 and move at least 56 px between 0.9 s and 2.0 s. Logos checked by host in both languages (Codex `$`, Pi `/skill:`, implicit sentence). Detail panel opened in light and dark at all three widths. `bun run lint:check` passes (after `bun install --frozen-lockfile`).

## Not tested
Real browsers other than Chromium headless, screen readers, and touch devices. Reduced-motion was exercised only through the review tool and the screenshots (all taken with `reducedMotion: reduce`); live motion was sampled for the hops only. The Detail panel was visually checked on 4 of 14 topics (Añadir un CLI at 768 light, Primera vez and Sin nadie delante at 390 light, Preparación opening at 1440 light); the other topics reuse the same classes but were not each opened. The Detail text was not diffed programmatically against the old deck; production topics were copied by hand.
