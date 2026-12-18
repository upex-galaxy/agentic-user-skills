# Notes: session-handoff-close deck

Files changed: `skills/session-handoff-close/how-it-works.{es,en}.html` (new), this folder.
Built from the approved wake-on deck of this repo (Explicit/Implicit toggle) with `build.py` from one ES/EN data file: 22 slides, 4 phases (Entregar/Hand over, Verificar/Verify, Cerrar/Close, Avisar/Report), frames `term`, `edit`, `chat`, `session`.
Coverage: every section of SKILL.md and references/canonical-patch.md has a Detail topic (10 topics: purpose + invariant, outgoing, incoming, close, platform table, outcome + notify, fallback, unattended, canonical patch, other skills). There was no production deck, so there is no text to compare.
Untested: real Orca output (the `list --include-visual-layouts` JSON, `{"ok": true}`, and the error text are illustrative); Safari/Firefox; Windows.
Repo check: `bun run lint:check` passes. Handles (term_7f2a, term_9b3e, term_c001) are fictional.
