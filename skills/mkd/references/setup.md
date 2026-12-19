# MKD — Setup (there is none)

MKD ships as source and runs straight from the skill directory. There is **no
install step, no compiled binary, nothing added to PATH**.

## Requirements

- **Bun** (any recent version). It runs the TypeScript CLI directly. If
  missing: `curl -fsSL https://bun.sh/install | bash` (the user runs this, not
  the AI).
- **Orca** is optional. When the CLI finds it (`ORCA_TERMINAL_HANDLE` set, or
  `orca status --json` reports a reachable runtime) the default flow opens the
  deck in a worktree-bound Orca tab and blocks until submit. Nothing to
  configure; `--copy` opts out. See `SKILL.md`, "Pick the flow", and `references/flows.md`.
- **Claude Code artifact tools** (the `Artifact` tools or the `claude-artifacts`
  MCP) are optional too. `--artifact` renders a page the agent publishes as a
  claude.ai artifact; the answers come back through the artifact's database, and
  in sessions that can be woken a comment wakes them. See `SKILL.md`, "Pick the
  flow".

- **portless** is optional. If its proxy already runs in plain HTTP, served decks
  get a readable URL such as `http://mkd-sprint-plan.localhost:1355/`. The CLI
  never starts the proxy. Setup without sudo, TLS or `/etc/hosts`:
  `references/portless.md`.

## How the AI runs it

```bash
bun "<skill-dir>/cli/index.ts" <specPath> [flags]
```

`<skill-dir>` resolution:

| Install level | Path |
| --- | --- |
| Project | `<repo>/.claude/skills/mkd` |
| User (global) | `~/.claude/skills/mkd` |
| Plugin (`upex-skills`, claude.ai and cloud sessions) | the skill's base directory, as the harness shows it when the skill loads |

Installed via the skills CLI: `bunx skills add <repo-or-url> mkd` (project) or
`bunx skills add --global <repo-or-url> mkd` (user level).

## Footprint

Everything the tool writes lands under `~/.mkd/`:

| File | What |
| --- | --- |
| `spec-<name>.json` | The spec the AI writes (convention, keeps the repo clean). |
| `deck-<name>.html` | The rendered self-contained deck page (copy mode). |
| `artifact-<name>.html` | The artifact page fragment the agent publishes (`--artifact`). `<name>` falls back to `session`, so re-runs republish to the same artifact. |
| `result-<name>.json` | Result backup (wait mode: `--wait` or the Orca flow). |
| `<name>-img-*.{png,jpg,…}` | Pasted images persisted to disk (wait mode). |
| `opened-<name>.json` | Where the deck was last opened (origin + browser), used to warn before the answers split across two copies. |
| `config.json` | Standing preferences, written only by `prefs prefer-artifact on\|off`: `{ "preferArtifact": true }` makes artifact mode the default wherever an artifact tool set exists (`references/flows.md`, "Standing preference"). |

Nothing is ever written to the consumer repo's cwd — no `.gitignore` edits
needed anywhere.

## Notes

- The page loads Bricolage Grotesque / Albert Sans / Spline Sans Mono from
  Google Fonts with full system fallback stacks; offline the deck still works.
- Answers persist in the browser's localStorage keyed by `session`, so closing
  and reopening `deck-<name>.html` never loses work. In wait mode the origin is
  `http://localhost:<port>`, and the port is stable per deck (4747-4946, from
  `<name>` or else `session`), so rerunning the same spec reopens the saved
  answers. localStorage belongs to one origin in one browser: an Orca tab and
  the system browser never share it. A NEW deck for the same
  `session` reuses (and overwrites) that saved state — reuse a session slug
  only when re-opening the same set of items.
