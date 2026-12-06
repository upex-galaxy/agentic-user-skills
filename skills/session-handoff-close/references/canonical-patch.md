# Canonical handoff close snippet (for project `session-handoff` skills)

Drop this contract into a project's `.agents/skills/session-handoff/` (or `.claude/skills/session-handoff/`):

1. **In `templates/handoff.md` header** — add two lines under `> Repo:` so the handle always travels:

```markdown
> Predecessor: `<predecessor-name>` (session `<predecessor-session-id>`, terminal `<predecessor-terminal-handle or none>`).
> Coordinator to notify: `<coordinator handle / orca_session_id or none>`.
```

2. **In `references/successor-launch.md` § The first prompt** — pass the handle explicitly:

```markdown
> Read `<absolute path to the handoff>` top to bottom, verify your own handle and register the handoff, close predecessor `<predecessor-terminal-handle>` per `session-handoff-close`, and continue that session exactly where it stopped.
```

3. **In `references/successor-launch.md` § After the successor is up** — replace the old "Leave the predecessor's terminal open" paragraph with:

```markdown
## After the successor is up

The predecessor's last acts, in order:

1. Confirm on screen that the successor started and has the file.
2. Persist anything durable to memory (`mem_session_summary`); the handoff is disposable and gitignored, memory is not.
3. Stop. Do **not** close your own terminal before the successor is confirmed alive.

The **successor** closes the predecessor's tab once it has read the handoff, verified its own
handle (`$ORCA_TERMINAL_HANDLE` / `$env:ORCA_TERMINAL_HANDLE`), appended the entry to
`<handoffs-dir>/handoff-registry.jsonl`, and notified the coordinator (when named) with both
handles:

```bash
orca terminal close --terminal <predecessor-terminal-handle> --tab --json </dev/null
```

Use `--tab` for a single-pane tab so Orca durably removes its resume record (omit `--tab` if
another live pane shares the tab; on Windows PowerShell omit `</dev/null`). If the predecessor
cannot hand off (usage/weekly limit, frozen, crashed) or closing fails, notify the coordinator or
owner to close it. Full protocol: user-level skill `session-handoff-close`.
```
