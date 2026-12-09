---
name: session-handoff-close
description: 'Close the predecessor terminal tab cleanly after a session handoff so Orca leaves no duplicate live tabs or sleeping ghost entries. Use when handing off a session (outgoing predecessor passing its handle, or incoming successor verifying startup, registering its new handle, closing the old tab with `orca terminal close --tab`, and notifying the coordinator/owner), or when a predecessor is blocked on a usage limit and a coordinator closes it after the successor is up. Spanish triggers include "cerrar la sesión vieja", "cierre de relevo", "cerrar el predecesor", "handoff close". Not for waking dropped tabs after a reboot (wake-sessions) or delegating a scoped worker task (agent-orchestration).'
license: MIT
compatibility: 'Works on macOS, Linux, WSL and Windows wherever the `orca` CLI is installed. Without Orca (plain terminal or cloud session), records `close_status: manual` and asks the owner to close the old tab.'
metadata:
  author: UPEX Galaxy
---

# session-handoff-close

Close the outgoing session's terminal tab **from the incoming successor**, after the successor has
verified its own startup and registered its new address. Leaving the predecessor open leaves
duplicate live sessions and sleeping resume records (`asleep (no terminal)`) that Orca restores on
the next workspace open.

For the drop-in snippet that project-level `session-handoff` skills can embed, see
[`references/canonical-patch.md`](references/canonical-patch.md).

Where this fits in the session lifecycle (warm, cold, dropped, full, waiting): [`session-rescue/references/lifecycle.md`](../session-rescue/references/lifecycle.md). A cold predecessor that cannot run a handoff itself is rescued with `session-rescue`, then closed by the steps below.

## Hard invariant

- **The predecessor never closes itself before the successor is verified alive.** A session that
  closes itself mid-handoff cannot report a failed launch.
- **The successor closes the predecessor** using the handle carried in the handoff file and launch
  prompt, only after verifying its own startup and writing its new handle to the registry.
- **Never close `--all` during a handoff.** Only close the single `predecessor_handle` named in the
  handoff file, and only after confirming `predecessor_handle != successor_handle`.

## 1. Outgoing session (predecessor)

Before launching the successor:

1. Read your own terminal handle:
   - macOS / Linux / WSL (sh/bash/zsh): `printf '%s\n' "$ORCA_TERMINAL_HANDLE"`
   - Windows PowerShell: `$env:ORCA_TERMINAL_HANDLE`
   - Windows cmd: `echo %ORCA_TERMINAL_HANDLE%`
   - Fallback if unset: `orca terminal list --worktree current --json` and match your pane.
2. Write `Predecessor terminal: <predecessor_handle>` and `Predecessor session: <session_id>` in
   the handoff file header, plus `Coordinator: <handle or orca_session_id>` if a coordinator or bot
   tracks this session.
3. Include the predecessor handle in the successor's first prompt so it is treated as an instruction:
   > Read `<absolute handoff path>` top to bottom, verify startup and register your new handle, then
   > close predecessor `<predecessor_handle>` per `session-handoff-close` and continue where it stopped.
4. Confirm on screen that the successor started and has the file, save durable memory
   (`mem_session_summary`), and **stop**. Leave your own terminal open for the successor to close.

## 2. Incoming session (successor)

Execute these steps in order before starting project work:

1. **Read the handoff file** top to bottom and extract `predecessor_handle` and any `coordinator`.
2. **Verify your own address:** read your own `successor_handle` (same env var or `orca terminal
   list --worktree current --json`). Confirm `successor_handle` is non-empty and differs from
   `predecessor_handle`.
3. **Register the handoff** by appending one JSON line to `<handoffs-dir>/handoff-registry.jsonl`
   (same gitignored directory as the handoff file; never commit):
   ```json
   {"ts":"2026-12-06T03:00:00Z","lineage":"<base>","predecessor":{"name":"<old>","handle":"<old_handle>"},"successor":{"name":"<new>","handle":"<new_handle>"},"handoff_file":"<abs_path>","close_status":"pending"}
   ```
4. **Close the predecessor tab** (when Orca is reachable and `predecessor_handle` is set):
   - Check whether the predecessor shares a split pane (`orca terminal list --worktree current
     --include-visual-layouts --json`).
   - Single-pane tab (the common case): close the whole tab and wait for durable persistence so
     Orca deletes its resume record:
     ```bash
     # macOS / Linux / WSL
     orca terminal close --terminal <predecessor_handle> --tab --json </dev/null
     ```
     ```powershell
     # Windows PowerShell
     orca terminal close --terminal <predecessor_handle> --tab --json
     ```
   - Shared split tab: omit `--tab` so sibling panes stay open.
5. **Record the outcome:** append a second JSON line (or update the record) with `close_status`:
   - `closed` — `orca terminal close` returned `"ok": true`.
   - `not_found` — handle already gone (`terminal_handle_stale` or unknown); do not retry blindly.
   - `failed` — any other error; keep the exact error message.
   - `manual` — no Orca runtime on this machine; tell the owner to close the old terminal.
6. **Notify the coordinator / bot** (when the handoff names a coordinator or bot such as Yuki):
   write a short plain-text body to a scratch file and send via `orca orchestration send --to
   <coordinator> --type info --subject "handoff: <successor_name>" --body-file <file> --json`
   listing `predecessor_handle`, `successor_handle`, `handoff_file`, and `close_status`. If
   `close_status` is `not_found` or `failed`, flag it explicitly so the coordinator or owner can
   verify no duplicate tab remains.

Done means the registry entry is written, the predecessor tab is closed (or `not_found`/`failed` is
reported to the coordinator/owner), and the coordinator has the new handle.

## 3. Fallback when the predecessor cannot hand off

When the outgoing session is blocked on a usage/weekly limit menu (`blocked (usage-limit)`),
frozen, or crashed:

1. The coordinator (e.g. Yuki) or owner launches the successor pointing to the old transcript path
   (without `claude --resume` if over 700k or still owned by a live PID), passing the old terminal
   handle in the brief.
2. Wait for the successor to confirm it is alive and registered its new handle.
3. Either the successor (step 2 above) or the coordinator closes the blocked predecessor tab:
   `orca terminal close --terminal <old_handle> --tab --json`.
4. If the old entry has no terminal handle (`asleep (no terminal)`), it cannot be targeted with
   `--terminal`: follow `wake-sessions` § Ghost entries.

## Cross-platform reference

| Platform | Own handle | Close command |
|---|---|---|
| macOS / Linux / WSL (`sh`/`bash`/`zsh`) | `$ORCA_TERMINAL_HANDLE` | `orca terminal close --terminal "$OLD" --tab --json </dev/null` |
| Windows PowerShell | `$env:ORCA_TERMINAL_HANDLE` | `orca terminal close --terminal $old --tab --json` |
| Windows `cmd` | `%ORCA_TERMINAL_HANDLE%` | `orca terminal close --terminal %OLD% --tab --json < NUL` |
| No Orca runtime (plain terminal / cloud) | n/a | Record `close_status: "manual"`; ask owner to close old tab |

## With nobody at the keyboard

Closing the single `predecessor_handle` named in the handoff file is authorized unattended once
steps 2.1–2.3 succeed and `predecessor_handle != successor_handle`. Never run `--all` unattended; if
closing fails or the handle is missing, record the outcome, notify the coordinator, and continue.
