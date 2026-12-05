# Provider: JITSO (`jitso` mode)

Read `providers/orca.md` first: JITSO rides on the same Orca runtime, mailbox, wake and mail rules. This file holds only what differs. Direct-mode launches and the messaging below were measured on a real Orca, and a conductor's fleet run (JITSO v0.12) is the attended run that JITSO v1.0.0, the stable release, rests on. The report channel, `jitso cost` and the cloud, worktree and Windows notes up to JITSO v1.2 are written from JITSO's own docs and source, not run from this skill. JITSO may not be installed; the gate below decides.

## Gate

`jitso` only when the `jitso` binary is on PATH AND `<repo root>/jitso/jitso.yaml` exists. Every other case is `native`. `jitso init` sets a project up; like `setup` and `install`, run it only when the human asked. Then run `jitso doctor` once (read-only); a non-zero exit stops the run: report its line. Load the JITSO usage skill before anything else; it owns the flags and the exit codes, this file does not copy them.

On Windows `jitso launch` does not run (it needs `/bin/sh`) and WSL is not tested, so a fleet there is `native`. Since JITSO v1.2 the Claude Code guard also covers the PowerShell tool: a registration made earlier covers only Bash until `jitso setup hook` runs again, and `jitso doctor` says so. The guard does not read `Invoke-Expression`, `-EncodedCommand`, a program held in a variable or text piped into a shell.

## Launch

Only `jitso launch` starts a session. The JITSO guard denies just that: `worker-start`, `start_worker` and a terminal or worktree that runs a harness, or the harness itself. Never retry a denied call, go back to `jitso launch`.

1. Run by Orca, as in `orca.md` section 2. No Task: in fleet mode `jitso launch` rejects `--task` and JITSO creates the Task itself from the brief.
2. Write the brief to `.jitso/briefs/<name>.md` (the launcher reads that folder only), headings `Goal`, `Scope`, `Done when`, `Report format`, built from `templates/COMMON.md` plus `templates/W-brief.md`. The brief checks only warn: fix and preview again.
3. Preview, then launch for real:

```bash
jitso launch --build <id> --brief .jitso/briefs/<name>.md --mode fleet --run <run> [--worktree <sel>] [--parent <launch id>] --dry-run
```

Omit `--parent` for a top conductor (one a human started). A launched conductor passes its own launch id. The conductor still creates and verifies the worktree (`conductor-cycle.md` section 2) and passes it with `--worktree`. A clean dry run does not promise the real launch works.

## Cloud session (JITSO v0.12)

A worker that starts on a branch of its own runs here, not in a new local worktree (JITSO v1.1). Dependencies, tools and variables go in the cloud environment's setup script. Stay local when the job needs fleet mode or a cost figure at close.

`jitso launch --cloud --build <id> --brief <file> --mode direct` runs the session as a Claude Code cloud session, off this machine's CPU and memory: for a heavy job. It is direct mode only (no `--run`, no `--task`, no mailbox, no `worker_done`), so it is never a fleet worker.

- It clones the pushed commit of a GitHub branch. An unpushed or ahead branch is refused (exit 3): push it (JITSO never pushes) or pass `--allow-unpushed` to launch from the last pushed commit. `--allow-unpushed` without `--cloud` is refused.
- Only a Claude build without `user:` items, `subagents`, `tools` or `agents_md: exclude` can run there. The owner's settings and the guard stay behind, so only what is committed reaches it.
- The results are the commits it pushes (the branch the brief names, else `jitso/<id>`) and its last message, which is its report. Name the branch in the brief.
- The card prints the session address. With a warning that none appeared, check claude.ai/code before launching again: a session may exist.
- `--cloud-env env_<id>` (JITSO v0.13.1) picks the cloud environment; without it the `cloud_environments` default of `~/.jitso/jitso.yaml` applies. The ids belong to the owner's account: never put one in a build.
- A follow-up is `claude -p "<message>" --cloud <session id or address>`, the one `claude --cloud` line the guard lets through.
- `jitso close <launch id>` ends the registry entry and gives no cost. Only claude.ai/code stops the session. `jitso reap` leaves it running.

## Composing a build

A build's `harness:` is `claude`, `codex`, `opencode` or `pi`. The others honor less than Claude Code, and `jitso build validate` rejects a build that asks for what its harness cannot give: codex takes no subagents, `tools` or `user:` items and keeps the owner's own Codex MCP servers (the launch prints a note); opencode takes no subagents, `tools` or `agents_md: exclude`; pi takes no MCP server at all. Only a local claude launch reports tokens and a USD estimate at `jitso close`.

Run `jitso arsenal` to see what a build may name; `--all` adds what a restricting allowlist leaves out. An absent or empty list is open. A conductor composes just in time: `jitso build draft -` (`id`, `model`, `effort` are enough) and launches the draft; `jitso build save <id>` is optional and asks nothing. User skills and MCP servers are `user:<name>`, restricted by `~/.jitso/jitso.yaml` when it lists any. OAuth servers are refused, and a literal secret in a user server's env, headers or args refuses the launch. Since JITSO v0.11 a Claude build may name a claude.ai connector as `cloud:<name>` (for example `cloud:supabase`); that worker reads the user settings layer, the only way connectors load, with the owner's plugins, user CLAUDE.md, user skills, user agents and every other MCP server cut. About 25 claude.ai skills, built-in plugin servers and the owner's `language` still reach it. A connector that `claude mcp list` does not show in that folder refuses the launch (exit 3) and names the ones available. Other harnesses refuse `cloud:`.

## Another repository (JITSO v0.8)

`jitso launch ... --repo <absolute path>` sends the worker there. Your repository keeps builds, briefs, registry and fleet; the target gives skills, MCP servers and instructions and needs no `jitso/jitso.yaml`. `jitso arsenal --repo <path>` lists what a build may name there; `jitso build draft <file|-> --repo <path>` drafts one. Exit 3 `is not registered in Orca`: the printed `orca repo add --path <path>` line trusts that folder, so tell the human (a launched conductor: its launcher), run it, relaunch. One direct Claude launch was measured; fleet mode and other harnesses were not.

## What travels

A launch that carries a package (the jitso skill for conductor builds and builds that name `jitso`, any `user:` item) writes `.jitso/launches/<id>/pkg/`, passed with `--add-dir`. The guard always travels, in the form each harness takes. Codex runs project hooks only after the owner trusts them (`codex exec` skips untrusted hooks silently). `jitso setup hook --scope user` guards the owner's own session, which JITSO does not launch.

Since JITSO v0.10 a Claude launch also writes `.jitso/launches/<id>/settings.json` (private to the owner) from the owner's `~/.claude/settings.json` and passes it with `--settings`. Every key travels (preferences, compaction switches, `env`, the owner's hooks without a second jitso guard) except context keys (plugins, marketplaces, skill overrides, MCP keys), the keys the build sets (`model`, `effortLevel`, `permissions.defaultMode`), `language`, `askUserQuestionTimeout`, `remoteControlAtStartup`, and any key the project's `.claude/settings.json` defines. The card and the launch event name the keys that travelled and the ones cut, never their values; `settings.include` and `settings.exclude` in `~/.jitso/jitso.yaml` adjust the cut. User plugins never travel. Codex, OpenCode and Pi launches carry no user settings yet.

Before a real launch a top conductor tells the human the build and the brief, unless they asked for exactly that; a launched conductor tells its launcher; fleet workers never ask the human. The build sets model, effort, MCP servers and skills: pass none of them.

## Naming and roster

The session name is `--name`, else the build id (suffixed while another live launch holds it): pass `--name <label>`, read the result on the card. The tab is titled `<name> [jitso:<id>]`; Claude Code may rewrite the live title to the name alone, so identify a worker by launch id or handle. The roster maps `<label>` to the launch id (`Launch id` column); the dispatch id still comes from `worker-list`.

## The report (JITSO v0.12)

`jitso launch` appends its own rules to `brief.md`, and they name the report file: `report.md` in the launch folder, as an absolute path. In `jitso` mode that file replaces `<scope path>/reports/<label>.md` of `templates/COMMON.md` and `templates/W-brief.md`: write the brief with their report sections and point its report path at the `report.md` the JITSO rules name, so the worker reads one path.

| Session | Channel |
|---|---|
| fleet worker | writes `report.md`, then sends one `worker_done` (outcome, files, `--report-path`) with a body of at most three sentences. Questions go as `orca orchestration ask`, also at once when a file the brief names cannot be read |
| direct | writes `report.md` and says its path in its last message |
| cloud | ends with the report as its last message |

`SendMessage` is for peers, never for a fleet worker's questions or final report. `report.md` is the one file a session may edit under `.jitso/launches/`. `jitso close` records its path as `report_path` in the end event when the file exists. Read the report before closing.

## Who is running and who talked

| Command | What it gives |
|---|---|
| `jitso fleet [--json] [--all]` | read only: every session Orca lists, this project first (launch id, name, state, handle, parent, repo, title). A worker finds a named peer here, and its own row marked `(you)` (`"self": true` in `--json`). A cloud launch shows state `cloud` and its address |
| `jitso link <from> <to>` | records that one session talked to another; each side is a launch id, a terminal handle, a live session name or an exact tab title |
| `jitso graph [--port <n>] [--json]` | for the human: a live view on `127.0.0.1` of sessions, hierarchy and who talked to whom, from any folder. It never reads message text |

A launched session has its launch id in `JITSO_LAUNCH_ID` (JITSO v0.12), and `fleet` finds its own row by that or by `ORCA_TERMINAL_HANDLE`; a cloud session has no `jitso` at all.

Every local `brief.md` ends with the rule: find the peer with `jitso fleet`; between two Claude Code sessions use `SendMessage` to the session name, then run `jitso link`; otherwise, or when the message is held, declined or undelivered, `orca orchestration send --to <handle> --from "$ORCA_TERMINAL_HANDLE"`, answered with `reply`. A Claude launch carries the owner's user settings, `crossSessionInbound` among them (see What travels); a session launched before JITSO v0.9 holds peer messages until it is relaunched. Orca warns that a terminal mailbox is lost if that terminal closes. A hand-opened session gets no rule: give it this section.

## Close

Instead of `worker-release`: `jitso close <launch id>` after integration is verified. It closes that terminal, confirms it is gone, then writes the end event; if it is still listed, nothing is written: retry. A Claude worker shows the owner's statusline since v0.10, but its cost of record is what `jitso close` prints for a local claude launch (see Cost). Then the orphan audit and worktree removal as usual: JITSO never creates or deletes a worktree, and `jitso reap --worktrees` (JITSO v1.1) only lists the linked ones no open launch uses, marked clean, dirty or unpushed. At the end of the fleet run `jitso reap --run <run>`: it ends launches whose terminal is gone and prints every worker no launch explains (a native start).

## Cost

`jitso close` prints the `tokens:` line and, since JITSO v0.12, a `cost:` line: `~US$ <x.xx>` estimated at API list prices of a stated date, which is not the plan's bill. A launch with a parent or children adds a `tree <root>:` total over its ended launches, and says how many still run. Copy both lines into the roster. `cost: unknown (...)` and a cloud launch's "not available" are the answer: record them as printed. The end event keeps `usd_estimate` and `prices_as_of` under `tokens`. The owner may override the built-in prices in `~/.jitso/jitso.yaml` (`prices:`).

`jitso close` prices launches only. For the conductor's own session and its subagents, `jitso cost <transcript path|session id|launch id>` (JITSO v0.13) prints the same two lines for any Claude Code transcript, subagent transcripts included. It writes nothing and does not call Orca; an id or path with no readable transcript exits 3.

## Re-sync

The list in `orca.md`, plus `.jitso/launches.jsonl` (append only, in the primary checkout) and `jitso reap --run <run>`.

## Open

Adopted terminals may skip auto-release; `jitso close` owns the close.
