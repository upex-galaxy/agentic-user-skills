# Which variables the agent sets, the secrets routes, loading a `.env` and the secrets variant

claude.ai warns that anyone who can use the environment can read its "Environment variables" field. That
sets the rule.

## The rule

| Kind | Examples | Who puts it in the field |
|---|---|---|
| Not secret | Public base URLs, feature flags, `BASH_DEFAULT_TIMEOUT_MS`, `BASH_MAX_TIMEOUT_MS`, `CLAUDE_CODE_SUBAGENT_MODEL`, public client ids, `NEXT_PUBLIC_*`-style values | The agent, by itself |
| Secret | API keys, tokens, service-role keys, passwords, client secrets, webhook URLs that carry a token | The person pastes (clipboard route below), or the script (secrets variant) after the person's yes |
| `OP_SERVICE_ACCOUNT_TOKEN` | The token of a **read-only** 1Password service account, scoped to a development vault or Environment, never production | A secret: the same rule as the row above |

When unsure, treat it as secret. The agent never reads a real `.env` to decide: it works from names
(`.env.example`) and from the person's answer.

## Secrets: order of preference

A claude.ai connector that already covers the service needs no secret at all. Otherwise:

| Order | Route | Use it for | What the session can read |
|---|---|---|---|
| 1 | **Network secret** («Secretos de red» / "Network secrets") | API keys that travel in a request header | Not the key: the proxy adds it after the request leaves the VM (doc) |
| 2 | **1Password service account**, with `op run` | Everything a network secret cannot carry: database URLs, signing keys, values a program reads itself | The token, and so every secret the account can read |
| 3 | **Plain variable** in the field | No 1Password, or one or two cheap development keys | The value |

**The service account token is readable by the agent in the VM**, and by anyone who uses the environment.
`op` hides nothing from the agent. What it adds is one source, a narrow scope, expiry, revocation and a usage
record. So: read-only, development only, never production. If it leaks, revoke it and rotate every secret it
could read.

A network secret is never attached to requests to GitHub, to `api.anthropic.com` and the public package
registries, to requests of the setup script, or to Claude Code's telemetry (doc). It needs an Anthropic-hosted
environment and an API reachable from the internet (doc).

## Steps for the person

These touch accounts, so the person does them. The agent gives the steps, and does only what this skill
already permits: network access and domains, the setup script and non-secret variables
(`configure-environment.md`), and the clipboard route or the secrets variant after a yes.

1. **Create the service account, with an expiry.** Make a development vault first if none exists (a service
   account cannot reach the Personal, Private, Employee or default Shared vault). Access cannot be changed
   later: a new vault means a new account.
   - For a vault, in your own terminal:
     `op service-account create <repo>-cloud-dev --expires-in 90d --vault <dev vault>:read_items`
   - For a 1Password Environment: on 1Password.com, **Developer** > **Directory** > **Other** (under
     Infrastructure Secrets Management) > **Create a Service Account**; do not let it create vaults; select the
     development Environment (read only). If the wizard offers no expiry, set one when you rotate the token
     ("Expire existing token").
2. **Save the token in 1Password.** It is shown once. Do not paste it in a chat.
3. **Add the token to the environment.** At claude.ai/code, open the environment's settings >
   **Environment variables**, add the line `OP_SERVICE_ACCOUNT_TOKEN=<token>`, then **Save changes**. Or keep
   it in a local file and use the clipboard route below.
4. **Add the network secrets.** Same dialog > **Network secrets** > **Add secret**: type **Bearer** for a key
   in a header, **Allowed websites** (the API's hosts), the header name and prefix (`Authorization` and
   `Bearer`, or for example `X-Api-Key` with no prefix), the key as the value, **Add**. The value cannot be
   viewed again; to change it, delete and add. On Team and Enterprise, the Admin and User roles get a shorter
   form with one host, and only an Owner adds secrets to a shared environment (doc).
5. **Allow the 1Password domains.** **Network access** > **Limited**, package managers checked, plus the list
   in `configure-environment.md`, "1Password domains".
6. **Install the Claude GitHub App** on the repository:
   https://github.com/apps/claude/installations/new. In an organization, an owner may have to approve it.
7. **Tie the repo to the environment.** Run `/remote-env`, pick it, and copy `remote.defaultEnvironmentId`
   from your user settings into the repo's `.claude/settings.json`.
8. **Check the plan's limits.** Service account reads are limited per hour and per day: 1,000 an hour per token
   and 1,000 a day per account on Individual and Families, 1,000 and 5,000 on Teams, 10,000 and 50,000 on
   Business.

Before company secrets go into an environment or a vault, the person confirms the company allows it.

## Loading a `.env` into the environment

**Default: the agent copies, the person pastes.** The agent puts the `NAME=value` lines on the clipboard and
the person decides where to paste them and pastes them. The agent prints names and a count, never a value.

```bash
# macOS. Linux: wl-copy or `xclip -selection clipboard`. Windows: `clip`. Only pbcopy is tested.
f=<path to the project .env>
grep -E '^(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=' "$f" | sed -E 's/^export[[:space:]]+//' | pbcopy
grep -Ec '^(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=' "$f"                              # count
grep -E '^(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=' "$f" | sed -E 's/^(export[[:space:]]+)?([^=]+)=.*/\2/'  # names
```

Narrow it to the names the person agreed on (`grep -E '^(A_KEY|B_TOKEN)='`) when the `.env` holds more than
the environment needs. Tell the person: how many lines and which names are on the clipboard, that the
"Environment variables" field is visible to everyone who can use the environment, that a clipboard manager may
keep a copy, and that you did not see the values. Then offer one of three ways to paste, and let the person
choose:

1. **Playwright, person pastes.** Open the profile headed, in a named session (`configure-environment.md`,
   section 1), at the environment's settings. Click inside the "Environment variables" field by selector
   (`textarea[name=environment-variables]`) and take no snapshot of it. Stop and wait. The person presses
   Cmd+V (Ctrl+V on Linux and Windows) in the window, saves the dialog and tells you. Then verify through the
   API, names only, no values, and close the session. If the field already holds lines, the paste goes at
   the cursor: the person clears or edits the old lines first.
2. **Manual.** The person opens claude.ai/code in their own normal session, opens the environment's
   settings, clicks the field and pastes.
3. **The script**, for real secrets only (below).

Clear the clipboard when the paste is done (`printf '' | pbcopy`).

**An agent cannot paste credentials into claude.ai for the person.** Claude Code's auto mode permission
classifier blocks an agent that pastes credentials into claude.ai, even when the person authorizes it in chat
(seen 2026-12-07). Do not look for a way around the block. The person's own Cmd+V in the window is not the
agent pasting: that is why routes 1 and 2 exist.

## The secrets variant

Only for real secrets, and only when the person wants the script to paste instead of doing it themselves.
It runs under that same classifier, so expect the block above and fall back to route 1 or 2. Three conditions,
in order.

1. **Warn.** Tell the person, in plain words: the field is visible to everyone who can use this environment;
   which names would go there; that the values go through the clipboard for a moment and are cleared; that
   you will not see them.
2. **Get a yes in this session.** A yes from an earlier session or for another environment does not count.
   No answer is no.
3. **Run the script, never print its input.** `scripts/fill-env-secrets.sh` reads the `.env` inside its own
   process, removes from the focused field the lines that set the listed names, puts only those names on the
   clipboard through stdin, pastes, clears the clipboard and reads back **names only**. Its preconditions are
   an open playwright-cli session on `CLAUDE_CLOUD_PLAYWRIGHT_PROFILE` and the focus in the field; when one
   is missing it says which, and pastes nothing.

Steps, with the session from `configure-environment.md` already open:

1. Open the environment's settings and click inside the "Environment variables" field. Take any snapshot
   you need only while the field holds nothing secret; a field that already holds secrets gets no snapshot,
   only a click by selector (`textarea[name=environment-variables]`). Keep the dialog open only as long as this takes: do
   not leave it open while you hand work to another agent or wait on the person, because focus can leave the
   field and the next paste would land somewhere else.
2. Add the non-secret lines yourself first, save the dialog, then open it again and click in the field. A failed
   run is undone by closing the dialog without saving, so unsaved work would go with it.
3. Run:

   ```bash
   bash scripts/fill-env-secrets.sh --env-file <path to the project .env> --names A_KEY,B_TOKEN --session "$S"
   ```

   Run it with `--dry-run` first: it counts and lists names and touches neither the clipboard nor the browser.
   **The focus must be in the field when you run it.** After the `yes`, and before it touches the clipboard, the
   script asks the page what has focus (tag, role, dialog, label; never a value). It pastes only into the
   `<textarea>` labelled "Variables de entorno" (Spanish account) or "Environment variables" inside a
   `[role=dialog]`. Another label: set `CLAUDE_CLOUD_ENV_FIELD_LABEL`. Anything else exits 9 with nothing copied
   or pasted; click the field and run again.

   **It replaces by name.** Lines that set a listed name (`NAME=` or `export NAME=`, every repeat) are removed
   before the paste; other lines and comments stay, and the new lines go at the end. A name the `.env` leaves
   empty or lacks is not pasted, so its old line stays. If the removal cannot be done or checked, it exits 11
   with the clipboard untouched.
4. The script asks `yes` on the terminal device. With no terminal (an agent's shell) it exits 7: give the
   person the exact command to run in their own terminal. **Never** point `CLAUDE_CLOUD_ACK_DEVICE` at a file or
   answer for them: the prompt is the person's yes.
5. After a pasted-and-read-back exit 0, save the dialog and close the session. **Take no snapshot and no
   screenshot of that dialog** and do not use `fill`, `type` or `eval` that echoes the field. The names read back
   are the proof.
6. Delete `~/.claude-cloud/.playwright-cli/` snapshots from the session, and tell the person which names were
   set and that the field shows them.

Exit codes of `fill-env-secrets.sh`:

| Code | Meaning | What you do |
|---|---|---|
| 0 | Pasted, each name set exactly once | Save the dialog, close the session |
| 1 | Bad usage, or none of the names is set in the file | Fix the arguments |
| 2 | Paste failed or read-back mismatch; the page holds none of the names | Close the dialog **without saving** (old lines may be gone from the field), open it again and retry, or the person pastes by hand |
| 6 | No `CLAUDE_CLOUD_PLAYWRIGHT_PROFILE` | Ask the person to set it |
| 7 | The person did not confirm, or no terminal | Give the person the command to run |
| 8 | No clipboard tool | Set `CLAUDE_CLOUD_CLIP_CMD`, or paste by hand |
| 9 | No open playwright-cli session, or focus is not the "Environment variables" textarea in a dialog (the message says which) | Nothing was pasted. Open the session or click the field, run again |
| 10 | Paste failed and the page could not be shown clean | Stop. The person checks the page and clears any field holding the names. No snapshot, no screenshot |
| 11 | The old lines could not be removed or checked (focus moved, read-only, the app reverted the value, a quoted value over several lines) | Nothing was pasted. Close the dialog **without saving**, open it again and retry; a multi-line value is edited by hand |

After a failed paste the script finds the element that took it. If it holds any of the names (a kept comment
counts) it selects all and deletes, then checks the page no longer contains them. Lines removed before the paste
are not put back: the saved values return only by closing the dialog without saving. The clipboard is cleared on
every exit.

What it guarantees: values appear in no argument, log, file, stdout or snapshot, and the clipboard is cleared
at exit. What it does not: the field itself shows the values to anyone with access, and a clipboard manager on
the machine may keep a copy. Say both when you ask.

Verified live (2026-12-02, fake values): the script pasted into the real field (a
`<textarea name=environment-variables>` in a dialog, labelled through `aria-labelledby`), read back by name, and
exited 9 with the focus elsewhere. Replace by name is **not** verified on claude.ai: it was checked on a local
React controlled textarea in headless Chrome (2026-12-03) and by offline tests with a fake `playwright-cli`.
