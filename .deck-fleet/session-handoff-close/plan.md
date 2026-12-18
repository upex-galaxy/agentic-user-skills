# Plan: session-handoff-close deck

Base: the approved wake-on deck of this repo (docs/deck-wake-on, with the Explicit/Implicit toggle), rebuilt from one ES/EN data file.
Frames reused: `chat`, `term`, `edit`, `session`. Chat window is named `Chat` (neutral).

## Cover (§2.1)
`disable-model-invocation` is not set, so Implicit stays enabled.
- Explicit: `/session-handoff-close close predecessor term_7f2a` (Codex `$`, Pi `/skill:`).
- Implicit: "Close the old session term_7f2a now that the successor is up". Callers named: `session-continuity`, `session-rescue`, `wake-sessions` (they route to it) and project `session-handoff` skills (canonical patch).

## Entry routes
Person, another session (handoff/continuity/rescue/wake-sessions), a coordinator/bot (fallback). Upstream artifact: the handoff file.

## Phases (four, as the base)
| # | Phase | Tools | Carried object |
|---|---|---|---|
| 1 | Pass the handle (predecessor) | terminal, editor (handoff header), chat (first prompt) | `term_7f2a` |
| 2 | Verify and register (successor) | editor (handoff file), terminal, editor (registry line) | `handoff.md`, `registry.jsonl` |
| 3 | Close the tab | terminal (layout check, close --tab), session window | `--tab` |
| 4 | Record and report | terminal (close_status, notify), session (fallback / unattended) | `close_status` |

Side routes: shared split tab (omit `--tab`), no Orca (`manual`), `not_found`, `failed`, blocked predecessor (fallback), nobody at the keyboard.

## Coverage (skill source -> phase -> Detail topic)
| Source | Phase | Detail topic |
|---|---|---|
| Intro, Hard invariant | 1 | What it is / Hard invariant |
| §1 Outgoing session | 1 | Outgoing session |
| §2 steps 1-3 | 2 | Incoming session: verify and register |
| §2 step 4 | 3 | Close the predecessor |
| §2 steps 5-6 | 4 | Record and notify |
| §3 Fallback | 4 | Fallback when the predecessor cannot hand off |
| Cross-platform table | 3 | Cross-platform reference |
| Nobody at keyboard | 4 | With nobody at the keyboard |
| references/canonical-patch.md | 4 | Canonical patch for project skills |
| Related skills / lifecycle | 4 | With other skills |
