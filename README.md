# agentic-user-skills

A monorepo of **user-level agentic skills** — cross-agent tools that improve the *user's* experience across **any** repo and **any** coding agent (Claude Code, OpenCode, Cursor, Codex…), rather than skills tied to one project's stack.

Other repos (e.g. `agentic-qa-boilerplate`, `agentic-dev-boilerplate`) install these at the **user (global)** level via their installers, so the same skill is never duplicated per project. This repo is the single source of truth.

## Install a skill (user-level)

These skills follow the [`skills`](https://skills.sh) convention. Install one globally with:

```bash
bunx skills add --global https://github.com/upex-galaxy/agentic-user-skills mkd
```

A user-level skill loads automatically in every project — no per-repo wiring.

Install any other skill the same way, swapping the last word for its name:

```bash
bunx skills add --global https://github.com/upex-galaxy/agentic-user-skills humanizer
bunx skills add --global https://github.com/upex-galaxy/agentic-user-skills grill-me
```

Skills marked Manual only run when you type their command. Each adapted skill keeps its original MIT `LICENSE` file and a `Source:` line under its title.

## Skills

| Skill | Command | What it is |
| --- | --- | --- |
| [`agentic-audit`](skills/agentic-audit/SKILL.md) | — | An **evidence-based project auditor**: reads a whole repo (git history, context artifacts, agent config, tracker mirror, tests, CI) and drives the live app, then scores six axes 0-5 and writes a self-contained HTML evaluation. Two modes: `subject` (`dev` \| `qa` \| `pair`) picks the rubric, `lens` (`external` \| `internal`) picks the register and deliverable. Read-only on the target. |
| [`mkd`](skills/mkd/SKILL.md) | `bun cli/index.ts` (no install) | **MKD (Make Decision)** — a browser-based **decision-deck CLI**: the AI writes a spec of items (decision / question / report / answerable table) and the CLI renders a Catch-Up-style deck — one screen per item, options with **written justifications**, a ★ recommended badge, custom option, skip, quotes, live stats, localStorage persistence. Default flow is non-blocking copy-paste (the user pastes the Result JSON into the chat as the execution contract); `--wait` keeps a blocking same-turn handshake. Inside Orca the deck opens in a worktree-bound tab and **Send to Agent** returns the Result on stdout, with no copy step (`--copy` opts out). In Claude Code, `--artifact` renders the deck as a claude.ai artifact the agent publishes: **Send to Agent** stores the Result in the artifact's database and wakes the session, with no localhost and no copy step. Successor of `wokitoki`/`toki`. |
| [`humanizer`](skills/humanizer/SKILL.md) | — | Strips AI writing patterns from text a person will read: messages, posts, documents, READMEs. Upstream: Lauren Tan, `unslop` in [cursor/plugins](https://github.com/cursor/plugins) (`pstack/`). MIT. |
| [`writing-for-agents`](skills/writing-for-agents/SKILL.md) | — | Rules for writing skills and instruction files that agents follow: pointers, the two loads, a no-op test, positive prompting. Upstream: Matt Pocock, [mattpocock/skills](https://github.com/mattpocock/skills). MIT. |
| [`technical-writing`](skills/technical-writing/SKILL.md) | — | A docs standard: Diátaxis modes, Google developer style, Simplified Technical English. Covers docs, RFCs, READMEs, PR descriptions and commit messages. Upstream: Lauren Tan, [cursor/plugins](https://github.com/cursor/plugins) (`pstack/`). MIT. |
| [`grill-me`](skills/grill-me/SKILL.md) | `/grill-me` | Manual. A relentless interview that sharpens a plan or design, in rounds of numbered questions. Upstream: Matt Pocock. MIT. |
| [`grilling`](skills/grilling/SKILL.md) | — | The interview loop other skills call: asks until the plan or decision holds up. Upstream: Matt Pocock. MIT. |
| [`grill-with-docs`](skills/grill-with-docs/SKILL.md) | `/grill-with-docs` | Manual. The same interview, but it also writes the glossary and ADRs as decisions settle. Upstream: Matt Pocock. MIT. |
| [`domain-modeling`](skills/domain-modeling/SKILL.md) | — | Builds and sharpens a project's domain model: terminology, glossary, ADRs. Upstream: Matt Pocock. MIT. |
| [`teach`](skills/teach/SKILL.md) | `/teach` | Manual. Guided learning of a new skill or concept over several sessions, in a teaching workspace. Upstream: Matt Pocock. MIT. |
| [`wait-what`](skills/wait-what/SKILL.md) | `/wait-what` | Manual. Use it when the last message did not land: the agent re-pitches it. Upstream: Matt Pocock. MIT. |
| [`to-questionnaire`](skills/to-questionnaire/SKILL.md) | — | Turns a decision you cannot fully answer into a questionnaire for someone else to fill in. Upstream: Matt Pocock. MIT. |
| [`research`](skills/research/SKILL.md) | — | Investigates a question against primary sources and saves cited findings to a repo file. Upstream: Matt Pocock. MIT. |
| [`retro`](skills/retro/SKILL.md) | — | Retrospective on a coding session that proposes improvements to the agent's environment. Upstream: Matt Pocock. MIT. |
| [`diagnosing-bugs`](skills/diagnosing-bugs/SKILL.md) | — | A diagnosis loop for hard bugs and performance regressions, built around a feedback loop you can run. Upstream: Matt Pocock. MIT. |
| [`blast-radius`](skills/blast-radius/SKILL.md) | — | Finds what a change could break and proves its one safety fact by running code. Upstream: Lauren Tan, [cursor/plugins](https://github.com/cursor/plugins) (`pstack/`). MIT. |
| [`show-me-your-work`](skills/show-me-your-work/SKILL.md) | — | A decision trail for long or unattended work: a TSV log with one row per decision. Upstream: Lauren Tan, [cursor/plugins](https://github.com/cursor/plugins) (`pstack/`). MIT. |
| [`wizard`](skills/wizard/SKILL.md) | — | Generates an interactive bash wizard for steps only a human can do: credentials, dashboards, CI secrets. Upstream: Matt Pocock. MIT. |
| [`content-brief`](skills/content-brief/SKILL.md) | — | Writes a factual **content source document** for a social-content agent: a story-shaped markdown file where every number is labelled with its origin, discrepancies are resolved, private data is scrubbed, and hooks, angles, metaphors and a glossary close it. Produces the source, never the posts. Ships a checker script. Own skill. MIT. |
| [`content-teardown`](skills/content-teardown/SKILL.md) | `/content-teardown` | Takes video, reel, carousel and post links apart into layers an agent can read: metadata, transcript, mp4, frames, sound timeline, slides and caption. Writes to `~/.content-teardown/`. Python 3 standard library only; needs `yt-dlp`, `ffmpeg` and, per level, `whisper-cli`, `gallery-dl`, `earshot`, the `watch` skill and `playwright-cli`. Own skill. MIT. |
| [`explain`](skills/explain/SKILL.md) | `bun cli/index.ts` (no install) | Turns a topic, a PR or a document into an **animated explainer video**: the AI writes a scene file from ready-made pieces (70 pieces: flows, sequences, architecture, code, devices, numbers, tables, timelines, state machines, recorded footage), and the CLI checks the layout, dumps stills to review and exports a 1080p MP4 plus an HTML preview. Four presets (hologram, sketch, poster, studio) plus your own, bundled fonts. A release-demo mode records a preview deploy and turns it into a product demo that shows each acceptance criterion on the real app, checked by parallel verifiers before anyone sees it, and delivers it as a link with a receipt tied to the commit it shows. Optional sound effects and voice-over (Kokoro, or ElevenLabs through an MCP), both off by default. Needs only Bun and Chrome or Chromium. Output under `~/explainers/`; `prune` deletes exported MP4s, which re-export from `scene.js` and the voice cache. A recipe covers backend-only changes (before and after architecture, sequence, data model, states, HTTP exchange, tests), with invented content marked as illustrative. Own skill. |
| [`agent-orchestration`](skills/agent-orchestration/SKILL.md) | - | Doctrine for a **conductor plus a fleet of persistent worker sessions**: when to split work, topology by what the work writes, the worker contract, channel discipline, claims over shared data, the close sequence, unattended routines and a dated ledger of measured gotchas. Orca is the default provider (`native` launch); a `jitso` launch mode applies when the `jitso` binary is on PATH and the project has `jitso/jitso.yaml`. Loads beside the vendor `orchestration` guide (`orca skills get orchestration`) and points at it instead of copying it. Successor of the boilerplates' `orca-orchestration`. Own skill. MIT. |
| [`recursive-self-improvement`](skills/recursive-self-improvement/SKILL.md) | — | **Audits a session that used skills** and decides whose fault each failure was: the skill, the model, the user's intent or the environment. A three-level filter keeps it cheap (a script that reads the transcript with no model, a one-paragraph self-check, then the full audit), a recurrence ledger keeps one bad session from triggering an edit, and a person approves every change at three gates (findings, diff, apply) with a backup and a rollback. Ships the `rsi-polisher` subagent, which writes a tested candidate copy under `~/.rsi/candidates/` and never touches the live skill. Python 3 standard library only; state under `~/.rsi/`. A repo opts in with two lines in its `AGENTS.md`. Own skill. MIT. |
| [`secret-management`](skills/secret-management/SKILL.md) | — | **Keeps secrets out of chat, files and AI context**: the rules a session follows whenever a secret is near, what to do when a value is pasted in chat, and a 1Password setup for teams, agents and CI built on references instead of values. Ships a script that lists `file:KEY` pairs that look like plaintext secrets and never prints a value. Own skill. MIT. |
| [`cli-accounts`](skills/cli-accounts/SKILL.md) | — | **Personal and work accounts for command-line tools**, selected by folder with direnv, so agents in different repos run at the same time without switching. Ships a read-only audit that checks every work repo, worktree and Orca folder resolves the work profile and `$HOME` resolves none. Your paths live in `~/.cli-accounts/config`. Needs bash, git and direnv. Own skill. MIT. |
| [`cli-expertise`](skills/cli-expertise/SKILL.md) | — | **Learns any command-line tool from the help of the installed version**, one level at a time: version, top help, group, command, then the flags that return what you need. Covers where the help lives (`--help`, `help <command>`, `man`, topics), what to do when a command fails, and how to widen the search and report a bounded finding before saying a CLI cannot do something. Instructions only. Own skill. MIT. |
| [`wake-on`](skills/wake-on/SKILL.md) | — | **Watches something until it changes and wakes the session**, at zero model tokens while waiting: a PR review, a CI run, or anything a shell command prints. A watcher survives any number of events, reports its own failure, and ends when you say so or when the PR it watches is merged or closed. Bash only (`gh` and `jq` for the GitHub presets); state under `~/.wake-on/`. Own skill. MIT. |
| [`wake-sessions`](skills/wake-sessions/SKILL.md) | — | **Wakes up Claude Code sessions in Orca tabs** that dropped or got stuck after a reboot or a long pause: a read-only dry run maps each tab to its session with its evidence, context size, account, superseded handoff chains, usage-limit blocks, ghost entries and a cold-cache gate (cold sessions are never resumed or messaged: they go to `session-rescue`), then the safe ones are resumed one canary first (never replacing sleeping tabs with new terminals), verified for zero `TWO OWNERS`, asked what is still pending and mapped to a close. Ships `scripts/survey.py` (Python 3 standard library only, writes nothing); needs the `orca` CLI. Own skill. MIT. |
| [`session-handoff-close`](skills/session-handoff-close/SKILL.md) | — | **Closes the predecessor tab cleanly after a session handoff**: the outgoing session passes its terminal handle in the handoff file and launch prompt and stops without closing itself; the incoming successor verifies startup, registers both handles in `handoff-registry.jsonl`, closes the predecessor tab with `orca terminal close --tab`, and notifies the coordinator. Covers usage-limit fallbacks, cross-platform shells (macOS, Linux, WSL, Windows) and a drop-in canonical patch for project `session-handoff` skills. Instructions only. Own skill. MIT. |
| [`session-continuity`](skills/session-continuity/SKILL.md) | — | **A session that only waits on a person hands itself off**: it tells its bot what it waits on, arms a 30-minute timer (cache still warm), and if no news comes writes its handoff, files it in the bot's library and says it is safe to close; the bot registers a one-shot `orca automations create --once --on ...` wait and relaunches a fresh session with brief plus handoff. Bot-agnostic, cross-platform timer commands. Instructions only. Own skill. MIT. |
| [`session-rescue`](skills/session-rescue/SKILL.md) | — | **Rescues a Claude Code session whose prompt cache went cold** (idle over 1 hour) without writing to it: exports its transcript (redacted, clipped), writes a rescue packet that matches Orca's native manual handoff, and launches a fresh successor in the same workspace; the old session closes only with the owner's OK. Ships `scripts/export-transcript.py` (Python 3 standard library only) and `references/lifecycle.md`, the table of which session skill applies when. Needs the `orca` CLI. Own skill. MIT. |
| [`claude-cloud`](skills/claude-cloud/SKILL.md) | — | **Runs Claude Code cloud sessions in parallel**, one per unit of work: launch, wake from the web UI so the session gets the claude.ai connectors, queue, watch, harvest through git, and a table of measured traps. Bash scripts; needs `claude`, `git`, `playwright-cli`, Chrome and `python3`, plus a signed-in Playwright profile in `CLAUDE_CLOUD_PLAYWRIGHT_PROFILE`. State under `~/.claude-cloud/`. Own skill. MIT. |
| [`codex-cloud`](skills/codex-cloud/SKILL.md) | — | **Codex Cloud tasks**: create and publish an environment, variables, internet allowlist, SSH off, run from the web app, and the known gap that the Codex CLI cannot see the environment. |
| [`antigravity-cloud`](skills/antigravity-cloud/SKILL.md) | — | **Antigravity Remote tasks** with the Neon model: Remote project, setup script, per-project variables, `agy usage` quota check, no `--print` yet. |
| [`agent-cloud`](skills/agent-cloud/SKILL.md) | — | Short router: which cloud (Claude Code, Codex or Antigravity) fits a task. |
| [`playwright-profiles`](skills/playwright-profiles/SKILL.md) | — | **Keeps browser logins across `playwright-cli` runs** without exposing cookies: dedicated profiles per account and role, human login, one writer at a time, safe handoffs to workers. Headless by default; each machine notes beside a profile when it needs a visible window. Needs `playwright-cli`. Own skill. MIT. |

## Plugins

Some tooling cannot travel as a skill, because a skill is instructions and nothing more.
Anything that has to run **automatically on a lifecycle event** needs a plugin: the host
executes it, the model is not involved.

That is a different install path, in the same repo:

```bash
/plugin marketplace add upex-galaxy/agentic-user-skills
/plugin install readback@upex-agentic
```

| Plugin | Command | What it is |
| --- | --- | --- |
| [`readback`](plugins/readback/README.md) | `/readback:speak` | Speaks a short summary at the end of every reply, **without changing the reply itself**. Output only: no microphone, no conversation loop. Built for your own ElevenLabs voice (`PROVIDER=auto` falls back to Kokoro, then the system voice), with four personas, volume leveling and a user-only credit footer. Hooks `Stop` and `UserPromptSubmit`; failures are logged and reported, never fatal. Ships its own deck: [`how-it-works.es.html`](plugins/readback/how-it-works.es.html) / [`.en.html`](plugins/readback/how-it-works.en.html). |

### Skills in claude.ai and cloud sessions

claude.ai chat and Claude Code cloud sessions don't read the skills on your machine. The `upex-skills` plugin delivers selected skills to your claude.ai account:

1. In claude.ai, open **Customize > Plugins > Add > Add marketplace** and enter `upex-galaxy/agentic-user-skills`.
2. Turn on **Sync automatically** for that marketplace.
3. Add **UPEX Skills**, then start a new session.

It publishes the skills listed in the `skills` array in [`skills/.claude-plugin/plugin.json`](skills/.claude-plugin/plugin.json). To publish another skill, add its `"./<name>"` line and push to `main`. The plugin sets no `version`, so Claude Code treats each new commit as an update. claude.ai may not pick up a push by itself: use **Check for updates** on the marketplace.

Two of them bundle a program: [`explain`](skills/explain/SKILL.md) (needs Bun and Chrome) and [`mkd`](skills/mkd/SKILL.md) (needs Bun). Both ran from an installed plugin in Claude Code on macOS and in a cloud session, whose image already has Bun and Chrome. In a cloud session, `mkd` renders the page for a claude.ai artifact (`--artifact`), and Chrome runs `explain` without its sandbox ([why that matters](skills/explain/references/render-remote.md)). Listing them also shows them in claude.ai chat, where they are not tested, and a chat without code execution cannot run them.

If a machine also has these skills installed at user level, Claude Code lists both copies (`/grill-me` and `/upex-skills:grill-me`). To keep only the local one, run `claude plugin disable upex-skills@synced`.

### Skills or plugin?

| | `bunx skills add` | Claude Code plugin |
| --- | --- | --- |
| Installs | Instructions (`SKILL.md`, references) | Skills, commands, agents, **hooks**, MCP servers |
| Runs on a lifecycle event | no | **yes** |
| Cross-agent | yes (Claude Code, OpenCode, Cursor, Codex) | Claude Code today; see each plugin's compatibility table |

Prefer a skill. Reach for a plugin only when the thing has to fire on its own, or has to reach claude.ai and cloud sessions.


## Maintainer setup

This section is for the person who maintains this repo. To install a skill, use the commands above.

On the maintainer's machine the user-level copies of these skills are symlinks to the primary checkout, so an edit in either place is the same edit.

```text
~/.agents/skills/<name>  ->  <checkout>/skills/<name>
~/.claude/skills/<name>  ->  ../../.agents/skills/<name>
```

Run these from the primary checkout, on `main`:

```bash
bun run skills:link --dry-run   # print the plan, change nothing
bun run skills:link             # link every skill in skills/
bun run skills:status --fetch   # what is off, with the command that fixes each problem
bun run skills:unlink           # rollback: real copies of the working tree again
```

- `link` refuses to run from a git worktree or from any branch but `main`.
- A user-level directory that is in the way moves to `~/.agents/.skill-backups/<timestamp>/`, with the list of files that differ from the repo. Nothing is deleted.
- `link` removes this repo's skills from `~/.agents/.skill-lock.json`, after a backup, so `skills update -g` leaves them alone. Third-party entries stay.
- Do not run `skills add` or `skills update` for a skill of this repo on that machine: it replaces the link with a copy. `status` reports it and `link` repairs it.
- Never run `skills add` with a source path inside `~/.claude/skills`: the CLI empties that skill.
- To check at every session start, run `bun <checkout>/scripts/skills-link.ts status --quiet`. It prints nothing when all is well and exits 1 on a problem. In a Claude Code `SessionStart` hook, append `|| true` so the output reaches the session.

### One link for the whole Claude Code directory

`bun run skills:link --claude-dir-link` replaces the per-skill links under `~/.claude/skills` with one link, `~/.claude/skills -> ../.agents/skills`. Preview it with `--dry-run` first.

| What changes | Effect |
| --- | --- |
| Entries that existed only under `~/.claude/skills`, including Claude Code's `synced/` | They move to `~/.agents/skills`, where other agents can see them |
| Entries that existed only under `~/.agents/skills` | Claude Code loads them too, hidden folders such as old backups included |
| `skills remove <name> -a claude-code` | For a linked entry, it removes the skill for every agent |
| `rm -rf ~/.claude/skills/<name>` | It deletes the real skill |

In this layout `status` also reports any skill that disappeared since the last `link`. After a removal you wanted, run `link --claude-dir-link` again to accept it. `unlink` gives Claude Code its own directory back.

## Layout

```
agentic-user-skills/
  .claude-plugin/
    marketplace.json      # the plugin marketplace index for this repo
  skills/
    .claude-plugin/
      plugin.json         # the upex-skills plugin: which skill folders it publishes
    <skill-name>/
      SKILL.md            # frontmatter + when/what/how + first-run setup
      references/         # deep docs loaded on demand
      how-it-works.es.html  # the skill's self-guided deck (Spanish) + how-it-works.en.html, its English twin; self-contained
      how-it-works.en.html  # its English twin, same slides
      cli/                # OPTIONAL bundled CLI — decoupled, zero external deps
  plugins/
    <plugin-name>/
      .claude-plugin/
        plugin.json       # manifest: metadata + userConfig
      hooks/hooks.json    # lifecycle hooks
      commands/*.md       # slash commands
      scripts/            # what the hooks actually run
  package.json            # gate scripts (lint / types)
  tsconfig.json eslint.config.js .gitignore skills.sh.json
```

**A skill is just a directory.** It may be pure instructions (`SKILL.md` + `references/`) or bundle a self-contained CLI. Each skill is independently extractable.

## Conventions

- **Decoupled CLIs.** Any bundled CLI imports **runtime built-ins only** (Bun / `node:` built-ins) — zero external npm deps, relative imports only. This is what lets a skill travel via `bunx skills add` and stay independently extractable.
- **Python exception.** `content-teardown` bundles one Python 3 script (standard library only, no pip install) because its job is to orchestrate `yt-dlp`, `ffmpeg` and `gallery-dl`. `recursive-self-improvement` does the same with `scripts/rsi.py` for transcript scoring, hashing and diffs. `wake-sessions` does it with `scripts/survey.py`, a read-only reader of Orca, process and transcript state. Bun stays the rule for any CLI that ships TypeScript.
- **Shell skills.** `secret-management`, `cli-accounts`, `wake-on` and `claude-cloud` bundle bash scripts, because their job is to drive other command-line tools (`gh`, `direnv`, `git`, `claude`, `playwright-cli`). They run straight from the skill directory.
- **Other operating systems.** A skill runs on macOS, Linux, WSL and Windows, or says plainly which it does not. Shell scripts are bash: on Windows they run in WSL (or Git Bash), and PowerShell users get the PowerShell form in the skill's instructions where one exists. `.gitattributes` keeps `.sh` and `.py` files on LF endings.
- **Zero host footprint.** A bundled tool writes its output (caches, results, artifacts) under the user's home (e.g. `~/.mkd/`), never the consumer repo's cwd.
- **Plugins fail silent.** A plugin hook runs on every turn, so it must never interrupt the session. Any failure path — missing config, dead endpoint, absent dependency — exits 0 without output.
- **Plugins declare their compatibility.** Each plugin's README carries an OS table and an agent table, marking what is *tested* apart from what is merely *expected to work*.
- **Every skill ships its deck.** `how-it-works.es.html` and `how-it-works.en.html` sit in the skill folder, so the deck installs and updates with the skill (`~/.agents/skills/<name>/how-it-works.<lang>.html`). Each one is a self-contained, self-guided HTML deck built only from that skill's own files, on the [presentation standard](https://github.com/upex-galaxy/agentic-qa-boilerplate/blob/skill-presentation-lead/packages/decks/presentation-standard.md) of the QA boilerplate: a cover with an Explicit / Implicit toggle, origin, folder tree, phase map, tool walkthroughs, checkpoints and an optional Detail panel. The slide count follows the skill. The Spanish one uses tuteo and no opening ¿ or ¡. The boilerplates' Pages sites copy them on deploy and link to them from their user-level skills portal.
- **No install step.** A bundled CLI runs straight from the skill directory (`bun <skill-dir>/cli/index.ts`) — no compiled binary, nothing added to PATH.

## Toolchain

- **Bun** runs the TypeScript directly.
- Gates: `bun run types:check` (`tsc --noEmit`), `bun run lint:check` (ESLint, `@antfu/eslint-config`) and `bun run test` (`bun test`); `bun run repo:check` runs all three.

## License

MIT
