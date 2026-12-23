---
name: mkd
description: "Decision deck in the browser for heavy decisions or point-by-point feedback. Use when decisions carry weight (architecture, an implementation approach, a larger change, real tradeoffs) and need justified options, whatever their number; when a long plan, report or table needs a reaction per section or row. Not for small decisions (a yes/no, A or B, a default to confirm), however many: sweep those with the harness question tool (SPD)."
license: MIT
compatibility: [claude-code, opencode, cursor, codex]
allowed-tools: Bash(bun:*), Bash(command:*)
complementary_categories: [meta-skill]
---

# MKD (`mkd`) — Make Decision

MKD renders a browser deck where the user works through items **one screen at a time** (Slack Catch-Up style): decisions with justified options, questions with controls, report sections to react to, answerable tables. The answers come back as a **Result JSON**, which is the **execution contract**: execute exactly what it says.

No install step: the AI runs `bun "<skill-dir>/cli/index.ts" <specPath> [flags]` from the skill directory (`<repo>/.claude/skills/mkd`, `~/.claude/skills/mkd`, or the base directory a plugin install shows). Output (decks, results, images) lands under `~/.mkd/`, so a repo gets **zero footprint**. If Bun is missing, tell the user to install it (`curl -fsSL https://bun.sh/install | bash`); never substitute Node.

## Use it when

The **weight** of a decision picks the tool, never the count. A small decision (A or B, a default to confirm, fits in two sentences) is swept with the harness question tool (Claude Code `AskUserQuestion`, Codex `request_user_input`, OpenCode `question`, Gemini CLI `ask_user`), in as many rounds as needed (9 items on a 4-per-call tool are rounds of 4, 4, 1). A heavy decision goes to MKD.

| Situation | Use |
| --- | --- |
| Small decisions: A or B, a default to confirm, each fits in two sentences, however many | the harness question tool (SPD sweep) |
| Heavy decision: architecture, implementation approach, larger change, real tradeoff needing written context and justified options | **MKD** |
| A long report or plan to react to section by section | **MKD** (`report` items) |
| Row-by-row verdicts over a table | **MKD** (`table` item) |
| A reply anchored to exact phrases | **MKD** (highlight-to-quote) |
| No human at a browser (CI, non-interactive) | neither: emit plain output |

## MKD and SPD

`grilling` decides what to ask; MKD captures the answers when the decisions carry weight. A grilling round whose questions are heavy goes to a deck, and the Result JSON settles that branch of the tree.

SPD (Sweep Pending Decisions) and MKD are siblings that never overlap: SPD takes the small decisions, MKD the heavy ones. A turn that would end with open small items, in a session that may ask (below), asks all of them with the harness question tool, in rounds at the tool's own per-call limit until every item is asked. Each question offers the recommended option first, a free-text way out (the tool's automatic "Other") and a "Later" option unless it blocks. With no such tool, fall back to a numbered prose list with the recommended default and "later".

**Order for a mixed batch.** At the close of a turn that holds both, the heavy items go to an MKD deck first, then the sweep takes every remaining small item. A blocking item is asked at once, by whichever instrument fits.

**Who may ask.** The session the human types into sweeps and opens decks. A session launched by another session does so only when the human typed that request into its own session or its brief grants it in writing; otherwise it sends its pendings to its launcher. Subagents and routines never ask: they list their pendings in their report.

An MKD item the user skipped (decide later) is a deferral, not a rejection: the next sweep may re-raise it once.

## Writing a spec

Read `references/examples.md` (copy-pasteable specs) before writing the first one, and `references/schema.md` for every field, default and validation rule. A spec is a list of **items**, one screen each:

| Type | Screen | Answer captured |
| --- | --- | --- |
| `decision` | Problem (plain PM language), collapsible context balloons, options with written justification, optional custom option, note | `chosen` key (or `"CUSTOM"` + `customText`), `wasRecommended`, `note` |
| `question` | Markdown content, `single`/`multi`/`toggle` control, free text | `controlAnswer`, `text`, `quotes` |
| `report` | A report section to react to | `text`, `quotes` |
| `table` | One answer per row (popover controls + text) | `rows[]` with `controlAnswer`/`text`/`quotes`, plus item `note` |

Deck chrome, always on: intro screen, progress rail, sticky Previous / Skip for now / Next bar (skip means decide later, never a rejection), keyboard keys (1-6 pick, Enter or right arrow next, S skip; off while a field has focus, during IME composition and for 1.5 s after a typed character, so typed text never skips a card), summary screen, progress footer, dark default theme with a light toggle, localStorage persistence (closing the tab loses nothing). The user can also **Shuffle** the options and **Hide recommended** to decide without your nudge; both are display only.

### Justified options (the point of the tool)

1. Every option carries a written `justification`: what it buys and what it costs. The validator rejects an option without one (exit 2).
2. At most one option is `recommended`, and its justification says why it is the recommendation ("**Recommended** because ...").
3. The `problem` is plain language for someone without the full technical context; jargon and codenames go inside `context` balloons that explain how things work today.
4. Every real tradeoff the user should know about is written down: an unexplained option list is the failure this tool exists to remove.

5. **Option count.** Offer as many real alternatives as the question has: usually 2-3, up to 5 when the paths are genuinely distinct and viable, never padded. The custom option comes on top (6 slots).
6. **Even-handed justifications.** Give every option a justification of similar length (within about 20%), the same structure (value, then cost) and the same tone, so length and warmth do not reveal your pick. The recommendation lives only in the recommended option's own text and its `recommended` flag: the `problem`, the `context` and the other options never name it or lean toward it.
7. Refer to options by `label`, never by letter: the user can **Shuffle** the options, and the letters then follow the screen position, not the spec `key`. The Result still carries your original `key` in `chosen`.

Write `title`, `problem`, `content` and justifications in the user's language; the UI chrome is English.

## Media

`media` is an array on the intro, any item and any decision option: `image` (alt required), `video`, `embed` (Loom or YouTube URL), `link` (a preview card; the CLI reads Open Graph at build time), `diagram` (`format: "mermaid"`), `svg`. Two or more entries make a carousel. Local files are inlined (a picture used several times is stored once); videos become muted 480p WebM when `ffmpeg` exists (6 MB each). Every picture and diagram can open in a full-screen viewer with zoom, and an image can carry `full`, a higher-resolution source used only there. Option pictures preview at card width, and a click on a preview opens the viewer. With `optionMediaLayout: "compact"` they are small thumbnails: a click picks the option, and the viewer opens from **V** or "View option media". For the user to inspect a picture, put it in `media`, never as a link in the text: an artifact page cannot show remote images. Fields, limits and errors: `references/schema.md`.

The claude.ai artifact viewer blocks frames and remote images, so in artifact mode embeds become poster cards that open in a new tab. A deck that leans on playable embeds goes through the Orca, copy or `--wait` flow (full HTML, embeds play).

## Pick the flow

The CLI never picks artifact mode by itself (it cannot call artifact tools): you opt in with `--artifact`. Check your own tool list, not `CLAUDECODE=1`, which proves the harness and not the tools. Claude Code has two sets with different arguments: the `Artifact` tools, or the `claude-artifacts` MCP (`mcp__claude-artifacts__*`). The first matching row wins.

**Standing preference.** When your session has the `claude-artifacts` MCP, first run `bun "<skill-dir>/cli/index.ts" prefs` (one JSON line on stdout). `"preferArtifact": true` counts as the user having asked for an artifact, in every session and worker, with no wording in the brief. It comes from `~/.mkd/config.json` (`prefs prefer-artifact on|off` writes it) or the `MKD_PREFER_ARTIFACT=1|0` override; without either it is `false` and the table works as before. With the preference on, a local deck (Orca, copy, `--wait`) is only the fallback for a session with neither artifact tool set, and the CLI says so on stderr when it renders one.

| Environment | Flow | Command |
| --- | --- | --- |
| Claude Code with `Artifact`, `ArtifactData`, `ArtifactComments` (signed in to claude.ai), main session | **artifact mode** | `<spec> --artifact --title-prefix <session-name>`, then publish and watch |
| Claude Code with the `claude-artifacts` MCP, and the user asked for an artifact, `prefs` says `"preferArtifact": true`, or the user answers from another device | **artifact mode**; a local session is not woken by Send, so you read the answers on the user's next message, or the launcher reads them (`references/flows.md`, "Reading answers later") | `<spec> --artifact --title-prefix <session-name>`, then publish, declare and watch |
| Inside Orca (`ORCA_TERMINAL_HANDLE` set or `orca status --json` reachable) | **Orca flow**: tab next to the terminal, blocks until Send, Result on stdout. Run it in the background | `<spec>` |
| Anything else, no answer needed in this turn | **copy mode**: opens the browser, exits; the user pastes the JSON | `<spec>` |
| Anything else, the next step needs the answer now | **`--wait`**: serves, blocks until submit, Result on stdout | `<spec> --wait` |

A subagent runs none of these flows: it only lists its pendings in its report. A print session, or Claude Code with neither tool set, uses the Orca, copy or `--wait` rows; so does a `claude-artifacts` session unless its row above matches, because there the answers return on their own. Other commands and flags: `prefs` (above), `--copy` (force copy mode inside Orca), `--no-open`, `--port <n>`, `--timeout <min>`, `--no-portless`. A served deck uses a named URL (`http://mkd-<name>.localhost:1355/`) when a portless proxy already runs in plain HTTP: `references/portless.md`.

**Before running any flow, read the matching section of `references/flows.md`**: it holds the exact steps, the pending-deck rule for artifact mode, ports, exit codes and the `open-artifact <url>` subcommand.

## Reading the Result

```jsonc
{ "session": "...", "submittedAt": "...",
  "stats": { "total": 8, "answered": 5, "noted": 1, "skipped": 1, "recFollowed": 3, "overridden": 1, "custom": 1 },
  "items": [ { "id": "D1", "position": 1, "type": "decision", "status": "answered", "chosen": "A", "chosenLabel": "...", "wasRecommended": true, "customText": "", "note": "..." } ] }
```

- `status: "skipped"` means decide later: re-ask later, never assume a rejection.
- `status: "noted"` is a decision answered with a note and no option: act on the `note`, and ask if it does not settle the decision. It is not a skip.
- `position` is the card number the user saw (rail, card header, summary). When you talk to the user about a card, use that number, not your spec id.
- `chosen: "CUSTOM"` means execute `customText` as stated; ask if it does not add up. Read every item's `note`.
- `controlAnswer` decodes by control: `single` is `string|null`, `multi` is `string[]`, `toggle` is `boolean`.
- `quotes` are exact phrases the user highlighted: weight them when interpreting `text`.
- Match `items[].id` and `rows[].id` back to the ids you authored. Full shape: `references/schema.md`.
- Artifact mode stores the same object as a JSON string in `results/<session>` (field `result`). Read arguments differ per tool set: `references/flows.md`.

The page loads its display fonts from Google Fonts with system fallbacks; offline it degrades gracefully. The CLI uses Bun built-ins only (`cli/README.md`).
