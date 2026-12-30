# AGENTS.md — AI Persistent Memory · `agentic-user-skills`

> AI memory. Loads EVERY session. This repo is a **monorepo of user-level agentic skills** — skills
> that improve the *user's* experience across ANY repo and ANY coding agent (Claude Code, OpenCode,
> Cursor, Codex…), not skills tied to one project's stack. Other repos (e.g. `agentic-qa-boilerplate`,
> `agentic-dev-boilerplate`) install these at **user (global) level** via their installers — this repo
> is the single source so the same skill is never duplicated per project.
>
> Heavy per-skill detail → that skill's `references/`. Scripts → READ `package.json`. Setup → `README.md`.

---

## 1. CRITICAL RULES — ALWAYS APPLY

1. **CREDENTIALS**: ALWAYS read from `.env`. NEVER hardcode/guess. NEVER commit secrets.
2. **NO AI ATTRIBUTION**: NEVER include "Generated with Claude Code", "Co-Authored-By: Claude", or any
   AI-attribution line in commits or PR bodies. Commits look human-authored.
3. **CONFIRM BEFORE PUSH TO `main`**: never push to `main` without explicit user confirmation. Never
   delete a remote branch without confirmation.
4. **GIT HISTORY**: never rewrite pushed history (rebase/amend on pushed commits), never force-push a
   shared branch. Always add forward (new commits).
5. **QUALITY VERIFICATION**: after code changes verify in order — **types → lint → (E2E)**. No skipping.
6. **FILE OPERATIONS**: ALWAYS read a file before editing. Preserve formatting + indentation.
7. **SCRIPTS = READ `package.json` DIRECTLY**. Never quote build/test commands from this file — drift
   kills. Open `package.json` first, then answer.
8. **SKILL DECOUPLING (load-bearing for distribution)**: any CLI/code a skill bundles MUST import
   **runtime built-ins only** (Bun / `node:` built-ins) — **zero external npm deps**, relative imports
   only, no host-repo paths/aliases. This is what lets a skill travel via `bunx skills add`. A bundled
   tool must also leave **zero footprint** in the consumer repo: write any output (caches, results,
   artifacts) under the user's home (e.g. `~/.<tool>/`), never the cwd. **No install step**: a bundled
   CLI runs straight from the skill dir (`bun <skill-dir>/cli/index.ts`) — no compiled binary, no PATH.
   **One exception, `showtime`**: its whiteboard is an external Rust binary published by
   `upex-galaxy/showtime`. The skill ships only `scripts/ensure-showtime.mjs` (`node:` built-ins,
   Node or Bun), which installs a pinned release into `~/.local/bin` after the person says yes,
   with no `sudo` and no profile edits. Version and SHA-256 values are hardcoded in the script and
   change together. No other skill gets a binary without the same owner decision.
9. **LANGUAGE DETECTION + MIRRORING**: read the FULL user message, detect their working language, and
   mirror it in ALL conversational replies. Repo artifacts ALWAYS English regardless: code, comments,
   commits, PR titles/bodies, branch/file names, config values, external-action artifacts.
10. **DEFAULT COMMUNICATION — CAVEMAN**: if the `caveman` skill is installed user-level, respond at
    caveman level `full` by default (drop articles/fillers/pleasantries; fragments OK; technical terms
    exact; code/commits/PRs/security warnings always normal English). Revert only on explicit request
    ("normal mode", "habla normal", …). If not installed, no-op.

---

## 2. BEHAVIORAL LAYER — HOW THE AI REASONS

**THINK BEFORE CODING.** State assumptions. Multiple interpretations → present them, never pick
silently. Simpler approach exists → say so. Unclear → STOP, name the confusion, ASK.

**SIMPLICITY FIRST.** Minimum code that solves the problem. No features beyond the ask, no speculative
abstractions, no error handling for impossible cases.

**SURGICAL CHANGES.** Touch only what's required. Match existing style. Don't refactor unbroken code.
Remove only the imports/vars your change made unused.

**GOAL-DRIVEN EXECUTION.** Define success criteria, loop until verified. Multi-step → state a plan with
an explicit `verify:` per step (test passes, file exists, exit 0, types clean).

**EXPANDABLE RESPONSES (BUTLER).** Default to a terse headline that resolves the literal question, then
surface other topics as an atomic bullet menu (one specific topic per bullet, never broad buckets). The
user pulls; don't push every detail at once.

**PM VOICE (default register).** Headline reports user/product/quality value, not the technical action.
Composes on top of Butler. Suspend to a technical register when the message contains file paths / shell
/ errors / security / migrations, or the output is a commit / PR body / code block.

**VISUAL MAPPING.** When content is naturally tabular/sequential/hierarchical, prefer a table / ASCII
diagram / tree over prose — it should REPLACE prose, not decorate it.

---

## 3. ORCHESTRATION MODE — main conversation = command center, subagents = executors

USE SUBAGENTS FOR: reading/writing multiple files, research across the repo, git ops, verification
(types/lint/E2E), multi-file edits, long tasks. NO SUBAGENTS FOR: quick lookups, memory reads/writes,
asking the user, planning. Brief every dispatch with: goal, files to read, exact step-by-step
instructions, the report format, and the rules to follow. Run independent tasks in parallel ONLY when
they touch disjoint files; sequence anything that shares a file. On a subagent error → STOP, report
full context, no fix without approval.

---

## 4. REPO LAYOUT — how skills live here

```
agentic-user-skills/
  skills/
    <skill-name>/
      SKILL.md            # frontmatter (name, description; license, compatibility, allowed-tools,
                          #   complementary_categories when the skill bundles a CLI) + when/what/how
                          #   + a first-run SETUP section when the skill needs setup
      references/         # deep docs loaded on demand (schema, examples, setup)
      how-it-works.es.html  # the skill's visual deck (Spanish) + how-it-works.en.html, its English twin;
                          #   self-contained, self-guided (cover with Explicit/Implicit toggle, origin, folder tree, phase map, tool walkthroughs, checkpoints, optional Detail panel; slide count follows the skill), built only from the skill's own files, per the presentation standard of agentic-qa-boilerplate
      cli/                # OPTIONAL bundled CLI — decoupled, zero-dep (see Critical Rule #8)
        index.ts … ui/
  scripts/                # maintainer tooling, not distributed (skills-link.ts: see section 5)
  package.json            # name, bin(s), scripts (build / types / lint). READ it for commands.
  tsconfig.json eslint.config.js .gitignore README.md
```

**A skill is just a directory.** It may be pure instructions (SKILL.md + references) or bundle a
self-contained CLI. Keep each skill independently extractable.

**Write for other people's operating systems.** A skill that only runs on the owner's Mac is
incomplete: anything installable gets solved, but a person cannot swap their OS. Reach for
commands and tools every system ships (`sha256sum` or `shasum`, `stat -c` before `stat -f`,
`node:` and Bun APIs, `os.homedir()`, `path.join`). Give the Linux, WSL and Windows route beside
each OS-bound step (clipboard, open, install, keychain, `script`, Chrome paths), or say plainly
that none exists. Detect the OS in a script and keep each branch separate. Leave macOS paths
(`~/Library`, `/private/tmp`), `pbcopy`, `open`, `brew`, `launchd`, BSD `sed -i` and zsh syntax
out of a shared path. Ship `.sh` files with LF endings (`.gitattributes`).

**On the owner's machine this checkout IS the user-level install:** `~/.agents/skills/<name>` links
to `skills/<name>` here, so editing a skill at user level edits this repo.

---

## 5. DISTRIBUTION MODEL — how these skills reach users

- **Consumed project-level or user-level.** A skill lives in the consumer repo's `.claude/skills/<name>`
  (project) or `~/.claude/skills/<name>` (user, via `bunx skills add --global <this-repo> <skill>`).
- **No-install CLIs.** A bundled CLI ships as source and the AI runs it from the skill directory:
  `bun <skill-dir>/cli/index.ts <args>`. No compiled binary, no PATH entry, no Phase-0 build. UI assets
  are still imported `with { type: 'text' }` (embedded strings, no per-call I/O).
- **Zero host footprint.** A bundled tool writes its caches/results under `~/.<tool>/`, never the
  consumer repo's cwd — so running it inside any repo dirties nothing there.
- **Idempotent.** Re-running an installer overwrites in place; no duplicates across repos.
- **Owner's machine = symlinks.** `scripts/skills-link.ts` (`package.json`: `skills:*`) links every
  own skill to the primary checkout and reports drift. Never run `skills add` or `skills update` for
  an own skill there: it replaces the link with a copy. Everyone else installs as above. Details:
  `README.md`, "Maintainer setup".
- **claude.ai and cloud sessions = the `upex-skills` plugin.** Its root is `skills/` (marketplace
  `source: "./skills"`), and `skills/.claude-plugin/plugin.json` lists the published folders, one
  `"./<name>"` line each. No symlinks; a skill with a `cli/` is published only after its CLI ran from an
  installed plugin, locally and in a cloud session (`VERIFIED_CLI` in the test). A push to `main`
  publishes: leave `version` out of that manifest and its marketplace entry. Keep the list in
  `plugin.json` and the root at `skills/`: a claude.ai marketplace sync was reported to ignore the
  entry's `skills` array and to drop symlinks. A `plugin.json` at a root above `skills/` loads
  every skill, listed or not.
  `scripts/plugin-skills.test.ts` guards this.

---

## 6. TOOLCHAIN + VERIFICATION

- **Runtime/toolkit: Bun** (TS runs directly). Gates: `tsc --noEmit` (types) + ESLint
  (`@antfu/eslint-config` style — newline interface delimiters, `no-console` off).
  Always READ `package.json` for the exact script names; never quote them from memory.
- **E2E a bundled CLI with the `playwright-cli` binary** (drive the real running tool in a headless
  browser). Assert real-user visibility (computed `opacity`, `getBoundingClientRect`) and the tool's
  contract (stdout shape, exit code, files written) — NOT just DOM presence / `classList` (that hides
  CSS/JS-mismatch bugs).
- After any change: types → lint → E2E, in that order.

---

## 7. CURRENT SKILLS

| Skill | What it is | Status |
|---|---|---|
| `agentic-audit` (no binary) | An **evidence-based auditor of a whole project** — someone else's or our own. Sweeps git history, `.context/` artifacts, `.agents/` config, the tracker mirror, tests and CI, then drives the live app with `playwright-cli`, scores six fixed axes 0-5 and emits a single-file HTML evaluation. `subject` (`dev` \| `qa` \| `pair`) selects the rubric; `lens` (`external` \| `internal`) selects register and deliverable. Load-bearing invariant: **the rubric travels with the skill**, never read from the audited repo, or version drift scores as compliance. Strictly read-only on the target. | **v1** |
| `mkd` (no binary — `bun cli/index.ts`) | **MKD (Make Decision)** — a browser-based **decision-deck CLI**, successor of `wokitoki`/`toki` fused with the Catch-Up prototype. The AI writes a spec of `items` (`decision` \| `question` \| `report` \| `table`); the CLI renders a one-screen-per-item deck (progress rail, intro + summary, skip = decide later, live stats, localStorage persistence, verdigris+amber light/dark skin, MKD wordmark). **Default = non-blocking copy-paste**: render `~/.mkd/deck-<name>.html`, open browser, exit 0; the user pastes the Result JSON into the chat as the execution contract. `--wait` keeps the blocking loopback handshake (Result JSON on stdout; only mode with image paste). **Inside Orca** (`ORCA_TERMINAL_HANDLE` or a reachable `orca status`) the default is wait mode in a worktree-bound Orca tab, stable per-deck port, tab closed on exit; `--copy` opts out; the agent runs it in the background. A served deck gets a named URL (`http://mkd-<name>.localhost:1355/`) when a portless proxy already runs in plain HTTP; the CLI never starts the proxy, never uses TLS, sudo or `/etc/hosts` (`references/portless.md`). **In Claude Code** (opt-in, never automatic) `--artifact` renders a claude.ai Artifact fragment (`~/.mkd/artifact-<name>.html`, path on stdout); the agent publishes it with `capabilities: {db, comments}` and a watch, and Send writes `results/<session>` + `comments.sendToClaude`. A standing preference (`prefs`: `MKD_PREFER_ARTIFACT` or `preferArtifact` in `~/.mkd/config.json`) makes the agent take artifact mode wherever an artifact tool set exists; the CLI only reads it and notes it on stderr, never switches modes itself. **Hard rule (validator-enforced)**: every decision option carries a written `justification`; max 1 `recommended` per decision and its justification states the why. | **v2** |
| `humanizer` (no binary) | Strips AI writing patterns from text a person will read: messages, posts, documents, READMEs. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `writing-for-agents` (no binary) | Rules for writing skills and instruction files that agents follow: pointers, the two loads, a no-op test, positive prompting. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `technical-writing` (no binary) | A docs standard: Diátaxis modes, Google developer style, Simplified Technical English. Covers docs, RFCs, READMEs, PR descriptions and commit messages. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `grill-me` (no binary) | Manual. A relentless interview that sharpens a plan or design, in rounds of numbered questions. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `grilling` (no binary) | The interview loop other skills call: asks until the plan or decision holds up. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `grill-with-docs` (no binary) | Manual. The same interview, but it also writes the glossary and ADRs as decisions settle. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `domain-modeling` (no binary) | Builds and sharpens a project's domain model: terminology, glossary, ADRs. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `teach` (no binary) | Manual. Guided learning of a new skill or concept over several sessions, in a teaching workspace. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `wait-what` (no binary) | Manual. Use it when the last message did not land: the agent re-pitches it. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `to-questionnaire` (no binary) | Turns a decision you cannot fully answer into a questionnaire for someone else to fill in. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `research` (no binary) | Investigates a question against primary sources and saves cited findings to a repo file. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `retro` (no binary) | Retrospective on a coding session that proposes improvements to the agent's environment. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `diagnosing-bugs` (no binary) | A diagnosis loop for hard bugs and performance regressions, built around a feedback loop you can run. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `blast-radius` (no binary) | Finds what a change could break and proves its one safety fact by running code. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `show-me-your-work` (no binary) | A decision trail for long or unattended work: a TSV log with one row per decision. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `wizard` (no binary) | Generates an interactive bash wizard for steps only a human can do: credentials, dashboards, CI secrets. Adapted from upstream (MIT, original `LICENSE` kept in the folder). | Active |
| `showtime` (external binary, preflight in Node or Bun) | A live, interruptible lesson on a local whiteboard with local images, driven by the `showtime` CLI (`upex-galaxy/showtime`). `scripts/ensure-showtime.mjs` checks for version `0.4.0` or later; `--install` needs the person's yes, pins the release and its SHA-256, and writes only `~/.local/bin`. Only the agent chooses which local image to show, never text typed in the browser. Local-only, so it stays out of `plugin.json`. Own skill, MIT. | Active |
| `content-brief` (no binary) | Writes a factual **content source document** for a separate social-content agent: every number labelled with its origin, discrepancies resolved, private data scrubbed, hooks and angles at the end. Produces the source, never the posts. Bundles `scripts/check-content-doc.sh`. Own skill, MIT. | Active |
| `content-teardown` (Python script) | Takes video, reel, carousel and post links apart into layers (meta, transcript, video, frames, audio, slides). One Python 3 standard-library script, `scripts/content_teardown.py` (`--self-check` runs offline checks); output under `~/.content-teardown/`, Instagram login profile under `~/.content-teardown/.sessions/instagram` (mode 700, never opened or committed). Depends on external tools (`yt-dlp`, `ffmpeg`, `gallery-dl`, `whisper-cli`, `earshot`, the `watch` skill, `playwright-cli`), each reported as `ok:false` when missing. Own skill, MIT. | Active |
| `explain` (no binary, `bun cli/index.ts`) | Turns a topic, a PR or a document into an **animated explainer video**: the AI writes one `scene.js` from 70 pieces in 13 families (diagrams, screens, devices, numbers, annotations, movement, systems, camera, transitions, demo footage), and the CLI builds a self-contained HTML player, runs a QA gate (bounds, overlap, text fit, no opening inverted question or exclamation marks, determinism), dumps stills to review, and exports a 1080p H.264 MP4. Four presets (`hologram`, `sketch`, `poster`, `studio`) with bundled free fonts, plus user presets under `~/.explain/presets` (`preset new`, `check`, `use`, `promote`). Optional sound effects (synthesized in plain JS, mixed and muxed in the page) and voice-over (`say` on a scene; Kokoro started and stopped per use, or ElevenLabs only through an MCP, never an API key), both off by default; clips cached under `~/.explain/voice/`. Zero-dep export path: Bun plus a system Chrome or Chromium, no install, `ffprobe` optional. Output under `~/explainers/<yyyy-mm-dd>-<slug>/`. `prune` deletes exported MP4s, which re-export from `scene.js` and the voice cache. **Release demo mode** (`references/release-demo.md`): `record` drives Chrome over CDP through JSON flows and stores the screencast as timestamped JPEG frames at dpr 2 under `<dir>/footage/`; `demo` turns `demo.json` (acceptance criteria, credentials only as env var names) into one chapter per criterion with zoom to every click, cut waits and a blurred backstage with its diagram; `review` and three or four parallel verifiers gate the MP4; `pack` writes a secret-free render pack for a cloud session. `deliver` compresses the MP4 and writes a delivery page plus a receipt (`delivery.json`, tied to `demo.json`'s commit and current for it or for a head with the same tree) that a PR flow reads; `receipt` adds the URL after the agent or the person publishes it (a Claude artifact first, then Loom; Slack only carries the link). A video never goes into a PR as a file, and nothing deletes it automatically. Footage pages are served on loopback (`/assets/`), not self-contained. A backend-only change has its own recipe (`references/backend-change.md`: before and after architecture, sequence, data model, states, HTTP exchange and tests, only copied text shown as real). Own skill, MIT. | v1 |
| `agent-orchestration` (no binary) | Doctrine for a conductor plus a fleet of persistent worker sessions, successor of the boilerplates' `orca-orchestration`. Two launch modes behind one gate: `native` (Orca `worker-start`, the default) and `jitso` (only when the `jitso` binary is on PATH and the project has `jitso/jitso.yaml`); future providers add a file under `references/providers/`. Independent running Claude Code sessions talk through native `ListAgents` + `SendMessage` first, the Orca mailbox only as the bound fallback (`references/cross-session-messaging.md`). Generic: project values come from the project's profile (`.agents/project.yaml` `orchestration:` block, when present). Vendor grammar is never copied: it points at `orca skills get orchestration`. `references/gotchas.md` is the only file allowed dates and Orca versions; gotcha and hard-rule ids are never renumbered. Own skill, MIT. | Active |
| `recursive-self-improvement` (Python script) | **Audits a session that used skills**: decides whose fault each failure was (skill, model, intent or environment), keeps a recurrence ledger, and proposes skill fixes that a person approves at three gates (findings, diff, apply). A three-level filter keeps it cheap: N0 is `scripts/rsi.py scan` (no model, reads Claude Code transcripts), N1 is a one-paragraph self-check, N2 is the full audit. One Python 3 standard-library script, `scripts/rsi.py` (`--self-check` runs offline checks); state under `~/.rsi/` (`ledger.jsonl`, `briefs/`, `candidates/`, `backups/`), never the cwd. Ships the `rsi-polisher` subagent source in `agents/` (install copies it to `~/.claude/agents/`); the polisher writes only under `~/.rsi/candidates/`. A repo opts in with two lines in its own `AGENTS.md`. Own skill, MIT. | Active |
| `secret-management` (shell script) | Keeps secrets out of chat, files and AI context: standing rules for a session near a secret, what to do when a value is pasted, and a 1Password setup (references, agent cache pattern, CI, migration). Principles fit any manager. `scripts/scan-plaintext.sh` prints `file:KEY` names only, never a value. Every project, vault and item name in its examples is invented; keep it that way. Own skill, MIT. | Active |
| `cli-accounts` (shell script) | Personal and work CLI accounts selected by folder with direnv. `scripts/audit.sh` is a read-only check that prints variable names only. Machine paths come from the environment or `~/.cli-accounts/config` (`CLI_ACCOUNTS_WORK_DIR`, `ORCA_ROOT`, `CLI_ACCOUNTS_GITCONFIG`, `CLI_ACCOUNTS_CLAUDE_DIR`); the repo holds neutral `work` placeholders, never a real employer or profile name. Own skill, MIT. | Active |
| `cli-expertise` (no binary) | Learns any CLI from the help of the **installed version**, one level at a time (`--version`, `--help`, group, command), picks output flags such as `--json` before parsing text, knows the other places help lives (`help <command>`, `man`, topics), goes back to the exact command's help when one fails, and widens the search before reporting a bounded "cannot be done" finding. Complements `cli-accounts` (which account) and `secret-management` (secret values). Own skill, MIT. | Active |
| `wake-on` (shell scripts) | A zero-token watcher: a background bash watcher logs each change and a blocking `wake` command wakes the session. Presets `pr-review`, `gh-run`, `slack-reply` (a Slack user token from env or the OS keychain, `scripts/slack-wait.ts`), `command`; presets stay generic, project names arrive as parameters. State under `~/.wake-on/`. Own skill, MIT. | Active |
| `wake-sessions` (Python script) | **Wakes up local Claude Code sessions in Orca tabs** after a reboot or a long pause: survey, map tab to session, flag superseded handoff chains, usage-limit blocks (`blocked (usage-limit)`, not alive) and ghost duplicates (`asleep (no terminal)`), a cold-cache gate (`Cache` column; a session idle over 1 hour is never resumed or messaged, it goes to `session-rescue`), offer close candidates with confirmation, pre-checks, resume one canary first (never replacing sleeping tabs with `orca terminal create`), verify zero `TWO OWNERS`, ask each for its state, close with one front per row. `scripts/survey.py` is Python 3 standard library only, strictly read-only (`--self-check` runs offline checks) and writes nothing; it extracts only the two Orca ids from a process environment. Composes `orca-cli`, `orchestration`, `cli-accounts`, `wake-on`, `agent-orchestration`, `session-handoff-close`; `references/gotchas.md` is the only file with dates and Orca versions. Own skill, MIT. | Active |
| `session-handoff-close` (no binary) | **Canonical handoff close protocol** so outgoing sessions never leave live duplicates or sleeping ghost entries in Orca: predecessor carries its terminal handle in the handoff file and launch prompt and stops without closing itself; successor verifies startup, writes `handoff-registry.jsonl`, closes the predecessor via `orca terminal close --terminal <handle> --tab --json`, and notifies the coordinator/bot with both handles. Includes fallback when the predecessor is blocked (usage limit/frozen), cross-platform commands (macOS, Linux, WSL, Windows), and `references/canonical-patch.md` for project `session-handoff` copies. Own skill, MIT. | Active |
| `session-continuity` (no binary) | **Wait-on-a-person protocol for Orca sessions under a bot**: the session tells its bot what it waits on, waits 30 minutes with a background timer, then writes its own handoff, files it in the bot's handoff library and reports "safe to close"; the bot registers a one-shot `orca automations create --once --on` wait and relaunches a fresh session with brief plus handoff. Bot-agnostic (`bot:<name>`, `<handoff-library>` placeholders), timer commands for macOS, Linux, WSL and Windows. Links to `session-handoff-close`, `session-rescue`, `wake-on`, `wake-sessions`, `agent-orchestration` instead of repeating them. Own skill, MIT. | Active |
| `session-rescue` (Python script) | **Rescues a Claude Code session idle over 1 hour (cold prompt cache)** from the outside: `scripts/export-transcript.py` (Python 3 standard library only; redacted, clipped transcript and excerpt) plus a rescue packet that matches Orca's native manual handoff, then `orca agent launch` of a fresh successor in the same workspace. Rescue only above ~100k context with pending work and the owner's OK; the old session is never written to or closed without approval. State under `~/.agents/rescue/<session>/` (`SESSION_RESCUE_HOME`); Orca CLI from `ORCA_CLI_COMMAND` or PATH; `references/lifecycle.md` is the single table of which session skill applies when. Verified on macOS; Linux and Windows layouts untested. Own skill, MIT. | Active |
| `claude-cloud` (shell scripts) | The mechanics of Claude Code cloud sessions run in parallel: launch, wake from the web UI (headed Chrome with the profile in `CLAUDE_CLOUD_PLAYWRIGHT_PROFILE`, no default), queue, watch, harvest, measured traps. Domain-free: what a unit produces lives elsewhere. State, worktrees and `playwright-cli` snapshots stay under `~/.claude-cloud/`; snapshots show signed-in pages and are never committed. Deprecated Spanish script names and `CF_*` variables still work. Own skill, MIT. | Active |
| `playwright-profiles` (no binary) | Rules for browser authentication that persists across `playwright-cli` runs: working directory, session and profile kept apart, one writer per profile, human login, safe worker handoffs. Headless by default; a machine-local sidecar note (`<profile-dir>.launch.json`) records which profile needs a headed window. Keep profile names and blocked sites out of the skill. Own skill, MIT. | Active |
| `cache-heartbeat` (shell script) | Keeps the prompt cache of idle **Claude Code** sessions warm: an `asyncRewake` Stop hook sleeps about 50 minutes, then wakes the idle session with a one-line ping, so the first real message after a long pause reads the cache instead of rewriting the context. Opt-in per session or folder (allowlist); never pings Orca workers, bot chats or cloud sessions; stops after 8 pings and hands over to idle compaction. State per profile under `<CLAUDE_CONFIG_DIR>/cache-heartbeat/` (first run copies the old `latido/` folder). `install`/`uninstall` edit a settings file (dry run first, `--apply` writes a backup next to it). Tests in `scripts/cache-heartbeat.test.ts`. Own skill, MIT. | Pilot |

`mkd` security contract (do not regress): per-run `x-mkd-token` + loopback bind on `/submit` (`--wait`
mode); stdout carries ONLY the Result JSON (`--artifact`: only the fragment path); the server shapes the body AGAINST THE SPEC (unknown items
dropped, stats/`wasRecommended` recomputed server-side) and must pass through every legit field —
silently dropping unknown fields is the bug class that once bit `rows[]`/`images[]`.

---

## 8. CURRENT STATE

- **`main` is what ships**: the skills in section 7 install from it.
- **Sibling installers pick skills by name**: `USER_LEVEL_SKILLS` in `cli/install.ts` of
  `agentic-qa-boilerplate` and `agentic-dev-boilerplate` lists the ones each installs. Renaming or
  removing a skill folder needs the matching change there.
- **CI** (`.github/workflows/ci.yml`) runs on every PR and every push to `main`: types, lint, tests,
  and a copy-mode render of an `mkd` deck.

---

## 9. GIT WORKFLOW

Small skills monorepo → **GitHub-flow**: `main` is always usable; do feature work on
`feat/…` / `fix/…` / `docs/…` / `chore/…` branches → PR → `main`. Conventional commits
(`feat:` / `fix:` / `docs:` / `refactor:` / `chore:` …), one responsibility per commit, no AI
attribution, confirm before pushing to `main`. Use `gh` for PRs. (If you adopt the `git-flow-master`
skill, it auto-detects + adapts.)

**The primary checkout stays on `main`**: every session on the owner's machine loads its `skills/`
working tree, uncommitted edits included. Do branch work in a worktree (`git worktree add`), never by
switching the primary checkout. A small live-skill edit is committed on `main` there and pushed only
after the owner confirms (rule 3); larger work goes worktree → PR → `main`, then
`git pull --ff-only` in the primary checkout.

---

## 10. MEMORY (engram)

Engram is **per-project** — memories are scoped to this repo's path/remote, so history saved under
another repo (the WokiToki build that preceded `mkd`, under `agentic-qa-boilerplate`) will NOT
auto-surface here. In THIS repo: call `mem_save` proactively after any decision, convention, bug fix
(with root cause), non-obvious discovery, or established pattern — don't wait to be asked. Before
saying "done", save a `mem_session_summary` (Goal / Discoveries / Accomplished / Next Steps /
Relevant Files).

---

*AI persistent memory for `agentic-user-skills`. Update when structure, conventions, or skills change.*
