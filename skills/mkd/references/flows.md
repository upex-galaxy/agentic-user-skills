# MKD flows: exact steps per environment

Read the section for the flow `SKILL.md` picked. `<skill-dir>` is the skill's install directory (`<repo>/.claude/skills/mkd`, `~/.claude/skills/mkd`, or the base directory a plugin install shows). Specs live at `~/.mkd/spec-<name>.json`; output lands under `~/.mkd/`.

## Standing preference (`prefs`)

The owner can ask once for every deck to be a cloud artifact, so answers outlive the session that launched the deck and stay findable on claude.ai. The preference lives where every harness and worker on the machine reads it, and the CLI does the reading:

| Source (first match wins) | Value | Set it with |
| --- | --- | --- |
| `MKD_PREFER_ARTIFACT` env var | `1`/`true`/`yes`/`on` or `0`/`false`/`no`/`off`; anything else is ignored | the shell or the launcher, per run |
| `~/.mkd/config.json` | `{ "preferArtifact": true }` (other keys kept) | `bun "<skill-dir>/cli/index.ts" prefs prefer-artifact on` (or `off`) |
| none | `false`: the flow table as before | |

`bun "<skill-dir>/cli/index.ts" prefs` prints one line on stdout, `{"preferArtifact":true,"source":"config"}`, and exits 0. A session with the `claude-artifacts` MCP runs it once before picking a flow; `true` matches the MCP row of the flow table. A session with the `Artifact` tools takes artifact mode anyway. A session with neither set renders the local flow as before, and the CLI prints a stderr note that the preference asked for an artifact: say in your reply that the deck is local because this session has no artifact tools.

## Artifact mode (Claude Code with artifact tools)

The user answers inside a claude.ai artifact. **Send to Agent** saves the Result JSON in the artifact's database and posts a comment addressed to Claude. Nothing runs on localhost and nothing is copied.

Claude Code offers the artifact tools in one of two sets. Use the one in your tool list (in Code Mode, `searchTools` finds the MCP set):

| Step | `Artifact` tools | `claude-artifacts` MCP (`mcp__claude-artifacts__*`) |
| --- | --- | --- |
| Publish | `Artifact`: `file_path`, `icon`, `capabilities: {db: {}, comments: {}}` | `publish_files`, then `declare_capabilities` (below) |
| Watch | `ArtifactComments` `watch` | `watch {slug}` |
| Read answers | `ArtifactData` `get`: `url`, `collection: "results"`, `doc_id: "<session>"` | `db_get {slug, path: "results/<session>"}` |
| Close the thread | `ArtifactComments` `reply`, `resolve` | `read_comments {slug}`, `reply_comment {slug, thread, text}`, `resolve_comment {slug, thread}` |
| Can **Send** wake the session? | when the watch row says **auto-replies armed** | only a cloud session; a local one answers `not_armed` |

Each set rejects the other set's arguments: `db_get` takes one `path`, not `collection` and `doc_id`. If your tools' schemas differ from this table, the schemas win.

1. **Render**: `bun "<skill-dir>/cli/index.ts" ~/.mkd/spec-<name>.json --artifact --title-prefix <session-name>`. The session name is the first line of `ListAgents` ("This session is ...") or the terminal title. The CLI validates the spec, writes `~/.mkd/artifact-<name>.html` (a page fragment: `<title>` first, no doctype/html/head/body; both tool sets wrap it), prints only that path on stdout, opens nothing, exits 0. stderr names the db document the answer will land in. Exit 2 = bad spec.
2. **Publish**.
   - `Artifact` tools: `file_path` = the printed path, an `icon` (e.g. `checklist`), a one-line `description`, `capabilities: {db: {}, comments: {}}`.
   - `claude-artifacts`: `publish_files` attaches only files the session may read, so copy the page from `~/.mkd/` into your scratchpad directory (outside the repo). Call `guide` first if this session has not. Then `publish_files {files: [{path: "<absolute path of the copy>", as: "index.html"}], title: "<session-name> · <spec title>", icon: "checklist"}`. It has no `capabilities` argument: `read_declaration {slug}`, then `declare_capabilities {slug, base_version: <the version it returned>, capabilities: {db: {}, comments: {}}}`. Without that step **Send** cannot save.

   Give the user the link. Inside Orca, open it in a tab first: run `bun "<skill-dir>/cli/index.ts" open-artifact <artifact url>` from the user's checkout (it creates a tab bound to the worktree and checks that it loaded, never the system browser). stdout `opened`: say the deck is in the Orca tab next to the terminal. `skipped` or no Orca: give the link.
3. **Arm the watch, and know whether it armed.**
   - `Artifact` tools: `ArtifactComments` with `action: "watch"` and no `url` lists this session's watches. The artifact's row must say **auto-replies armed**; otherwise call `watch` with its `url`.
   - `claude-artifacts`: `watch {slug}` once. `wake.state: "armed"` means **Send** wakes you. `not_armed` (for example `reason: no_address`, which may arrive as a tool error) is final for this session: keep the artifact and use the fallback.

   Then end the turn or keep working; poll nothing. Tell the user what **Send** will do here, in their language:
   - Armed: "Press **Send to Agent**. If I do not answer within a minute, send me any message (for example `listo`)."
   - Not armed: "Press **Send to Agent**, then write me `listo` here. Your answers are saved, but **Send** cannot wake this session."
4. **Read the answers** on wake-up, and as your first action on every user message while the deck is *pending* (published, answer not yet read), with the read call in the table. The document id is the spec's `session` (stderr printed the exact id; characters a db path rejects become `-`). The `result` field is the Result JSON string: parse it and treat it as the execution contract. No document yet: answer the user normally and stay pending. Then reply on the comment thread with what you will do, and resolve it; if no thread is listed, say it in the chat.
5. **Fix the deck**: edit the spec, re-run the same command, publish again to the same artifact. The URL stays and saved answers persist (browser storage belongs to the artifact).
   - `Artifact` tools: the same `file_path` (or pass the artifact `url` from another conversation).
   - `claude-artifacts`: copy the new page over your scratchpad copy, call `list_files {slug}`, then `publish_files` with `slug` and `base_version`, and check `read_declaration` still lists `db` and `comments`.

### Reading answers later (no wake)

**Send** writes the Result to the artifact's database before anything else, so the answer outlives the session that published the deck. Who reads it, and how:

| Reader | How it learns the answer exists | Read call |
| --- | --- | --- |
| The publishing session, still open | the watch wakes it (armed), or the user's next message (step 4: first action on every message while the deck is pending) | `db_get {slug, path: "results/<doc id>"}`; `exists: false` means not answered yet |
| A worker that ends before the owner answers | it does not wait: it publishes, then puts the deck in its report (below) and finishes | none |
| The worker's launcher (bot or conductor) | the worker's report, then the owner's word in the bot chat ("listo", "answered the deck"), or the bot's next routine pass over its pending decks | the same `db_get` with the slug from the report |
| Anyone without the slug | `list_artifacts {query: "<title prefix>"}` finds the deck by title (`<session-name> · <spec title>`) | `db_list {slug, collection: "results"}` lists every Send of that deck |

A worker's report (for example the `worker_done` body) carries one line per deck: `mkd deck: <artifact url> · slug <slug> · db results/<doc id> · spec ~/.mkd/spec-<name>.json`. The launcher keeps that line on its item until the answer is read and acted on. Pass the worker or task name as `--title-prefix` so the title search finds it. A bot reads the answer with its own `claude-artifacts` tools (the owner's account owns the artifact), parses the `result` string as in step 4, and either acts on it or hands it to a fresh worker as the execution contract. Never poll in a loop: read on the owner's message or on a routine pass. A bot that wants a wake can call `watch {slug}` itself; it only arms where the chat has an address, so treat `not_armed` as normal.

**Why the wake can fail.** A local session on the `claude-artifacts` set cannot be woken. With the `Artifact` tools, a print session holds no watch, and in auto mode the classifier can decline the unattended auto-reply (the watch row then reads `auto mode did not approve ...`). The db write happens before the notice, so step 4 recovers the answers in every case.

View-only viewers see "Sending is not available in this view": they press **Copy JSON** and paste it into the chat. If the answers saved but the notice failed ("Saved, but Claude was not notified"), the user tells you in the chat and you read the db document as in step 4. Image paste is off in artifact mode.

## Orca flow (default inside Orca)

The CLI blocks until the user submits, so run it in the background: a foreground call holds the turn for up to 24 h.

1. Write the spec.
2. Run from the user's checkout:
   - **Claude Code**: Bash with `run_in_background: true` on `bun "<skill-dir>/cli/index.ts" ~/.mkd/spec-<name>.json`. The harness notifies you when the process exits; read its stdout then (measured on Orca 1.4.190).
   - **OpenCode / Codex / Cursor** (unverified): `nohup bun "<skill-dir>/cli/index.ts" ~/.mkd/spec-<name>.json > ~/.mkd/stdout-<name>.json 2> ~/.mkd/stderr-<name>.log &`. Once `~/.mkd/stderr-<name>.log` contains `result written to`, read `~/.mkd/result-<name>.json` (same Result as stdout). If the harness cannot keep a background process alive, pass `--copy` and use copy mode.
3. Tell the user the deck is open in a tab next to this terminal and **Send to Agent** returns the answers directly. End the turn or keep working.
4. When the process exits, act on the exit code (table below). Exit 0: stdout holds the Result JSON.

How Orca is detected: `ORCA_TERMINAL_HANDLE` is set, or `orca status --json` reports a reachable runtime. The executable resolves as `ORCA_CLI_COMMAND`, then `orca-dev` in an Orca dev checkout, then `orca-ide` on Linux outside a managed terminal (bare `orca` there is usually the GNOME screen reader), then `orca`. A failed check counts as "no Orca" and prints nothing.

| Environment | Flags | What happens |
| --- | --- | --- |
| No Orca | none | **copy mode**: render, open the system browser, exit 0 |
| No Orca | `--wait` | serve, open the system browser, block until submit |
| Orca | none | **Orca flow**: serve, open a tab bound to the current worktree, block until Send, Result JSON on stdout |
| Orca | `--copy` | copy mode, system browser, exit 0 |
| any | `--no-open` | same mode, nothing opened; path or URL goes to stderr |

The tab is bound with `--worktree path:<git toplevel of the cwd>`: run the CLI inside the user's checkout. After `orca tab create` the CLI checks `orca tab list` for the tab and a null `loadError`. If the tab cannot be created or fails to load, the CLI closes it, opens the system browser and says so on stderr. When the run ends (submit, timeout, Ctrl-C, SIGTERM) it closes its tab; if that fails, stderr says the tab points to a dead server.

**Stable port, persistent answers.** Each deck gets its own port in 4747-4946, derived from `<name>` in `spec-<name>.json` (else from `session`). A half-answered deck reopened from the same spec lands on the same origin and its answers come back. A busy port moves to the next free one and stderr says saved answers on the original port will not show. `--port <n>` overrides.

**Named URL (portless).** When a portless proxy already runs in plain HTTP, the deck also gets `http://mkd-<name>.localhost:<proxy port>/`, and that is the URL the CLI opens and prints, with the loopback URL on the next stderr line as a fallback. The origin then stays the same even when the deck's port moves. The CLI never starts the proxy and never uses TLS: with no proxy or no `portless`, it serves on loopback and prints one warning. It removes the route on every exit. `--no-portless` skips it. Rule, setup and doc quotes: `references/portless.md`.

**One copy of a deck at a time.** Browser storage is per origin and per engine, so the same deck in the system browser and in an Orca tab (or `file://` and loopback) keeps two sets of answers that never merge. The CLI remembers where it last opened each deck (`~/.mkd/opened-<name>.json`) and warns on stderr when this run opens it elsewhere: tell the user which copy is live. It also warns when an earlier `~/.mkd/result-<name>.json` backup exists (the next submit overwrites it).

## Copy mode (default outside Orca, non-blocking)

1. Write the spec to `~/.mkd/spec-<name>.json` (the page lands at `~/.mkd/deck-<name>.html`).
2. Run `bun "<skill-dir>/cli/index.ts" ~/.mkd/spec-<name>.json`. The CLI validates, renders a self-contained page, opens the browser, exits 0 at once. Nothing on stdout.
3. Tell the user the deck is open and that **Copy JSON** (footer) pasted into the chat brings the answers back. Continue or end the turn; never block or poll.
4. When the JSON arrives, treat it as the execution contract: `status: "skipped"` means decide later (re-ask later, never assume a rejection); `status: "noted"` is a decision answered with a note only (act on the note); `chosen: "CUSTOM"` means execute `customText` as stated (ask if it does not add up); read each item's `note`.

## `--wait` (blocking, same-turn answer)

Outside Orca, use it only when the next step needs the answer in this turn. `bun "<skill-dir>/cli/index.ts" <specPath> --wait` serves the deck over loopback (`--port`, default the deck's stable port) with a per-run `x-mkd-token` submit gate, waits for the submit (`--timeout <min>`, default 1440), prints the Result JSON to stdout (the only thing on stdout) and backs it up to `~/.mkd/result-<name>.json`. Image paste (clipboard to attachment) works only here and in the Orca flow: `images` arrive as absolute paths under `~/.mkd/` you can `Read`.

| Exit | Meaning | What to do |
| --- | --- | --- |
| 0 | submitted, Result JSON on stdout | parse it, continue the turn |
| 1 | timeout without submission (or runtime error) | the user is away, not an error: post a standby note, offer to relaunch |
| 2 | bad spec | fix the spec at the reported path, re-run |
| 130 | Ctrl-C | the user cancelled: ask what they want next |
| 143 | SIGTERM | relaunch with the same spec; the stable port brings saved answers back |
