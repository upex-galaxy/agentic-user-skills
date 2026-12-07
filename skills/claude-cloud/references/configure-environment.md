# Configure the cloud environment yourself

Procedure for a session that needs variables and a setup script in its Claude Code cloud environment and
sets them up on its own. Do not ask the person to click through claude.ai, except for the account steps listed
in `environment-variables.md`. Steps 1 to 4 do the work, step 5 reads it back. The variable rules are in `environment-variables.md`, the first-run test is in
`verify-and-diagnose.md`.

The UI route is what a first run and a live test measured on 2026-12-02; facts marked (doc) come from the
official documentation. The claude.ai UI changes: when a
label or a control is not where this says, work from the snapshot and trust it over this file.

**Labels follow the account's language.** The names below are the Spanish ones a live test saw, with the
English guess after a slash. Match by role and by what the control does, not by exact text.

## 1. Get access

Open the profile only for setup, to fix a failure or to attach MCP connectors (SKILL.md, "Required setup").

1. Load the `playwright-profiles` skill. Read `<profile>.launch.json` next to the profile if it exists.
2. `printenv CLAUDE_CLOUD_PLAYWRIGHT_PROFILE`. Empty: stop and ask the person to set it (SKILL.md, "Required
   setup"). Never use another profile.
3. Run `bash scripts/wake.sh --check`. Exit 0 means the profile is logged in. Exit 2 means the person must
   log in headed. You never type credentials. It opens a visible Chrome window on the profile: run
   `playwright-cli list`, close any session it left (`playwright-cli -s="$S" close`) and quit that window
   before step 4, or `open` on the same profile fails.
4. Open one session on that profile, headed (this profile needs a window), from `~/.claude-cloud`:

   ```bash
   mkdir -p ~/.claude-cloud && cd ~/.claude-cloud
   S=$(basename "$CLAUDE_CLOUD_PLAYWRIGHT_PROFILE")
   playwright-cli -s="$S" open https://claude.ai/code --profile="$CLAUDE_CLOUD_PLAYWRIGHT_PROFILE" --headed --browser=chrome
   ```

   One browser per profile: `wake.sh` takes `<profile>.lock`, so do not run it while this session is open.
5. Loading a `.env` is the person's paste, not yours: copy the lines to the clipboard, leave the focus in the
   "Environment variables" textarea, wait for the person's Cmd+V and verify by API (names only). The routes,
   including the `scripts/fill-env-secrets.sh` variant for real secrets, are in `environment-variables.md`
   ("Loading a `.env` into the environment"). A dialog that holds or will receive secrets stays open only while
   the person works in it, never while you wait on another agent.
6. Work, then `playwright-cli -s="$S" close`. Snapshots land in `~/.claude-cloud/.playwright-cli/` and show
   signed-in pages. Never commit them. Delete them when you finish.

## 2. Find the settings

1. On claude.ai/code, open the environment selector above the message box (button «Entorno: <name>» /
   "Environment: <name>").
2. To edit an existing environment, hover its row: a gear «<name>, ajustes» / "<name>, settings" appears only
   on hover (it is not an arrow). Click it.
3. To create one, click «Nuevo entorno» / "New environment". It opens a dialog with Name, Repositories
   (prefilled with the current repo), Network access, Network secrets, Setup script and Environment
   variables. **Fill everything inside this dialog.** It saves only with «Añadir entorno» / "Add environment",
   disabled until the name is not empty.

## 3. Set the fields

| Field | Set | Where the value comes from |
|---|---|---|
| Repo | The repo the work runs in | The git remote of the project |
| Network access | **Limited** with **Allow package managers** (the default) covers installs. Add the extra domains under «Dominios permitidos» / "Allowed domains", one per line, `*.` matches subdomains (doc). **Full** only when a domain cannot be listed; **None** blocks installs (doc) | The project's real needs, not a guess |
| Setup script | The rendered template (below), pasted with `fill` or uploaded with «Elegir archivo» / "Choose file" | `scripts/render-setup.sh` |
| Environment variables | The non-secret ones, `NAME=value` per line | `environment-variables.md` |
| Network secrets | API keys that travel in a header. The person adds them | `environment-variables.md` |

### Setup script

```bash
bash scripts/render-setup.sh --name <project>        # dependencies only; prints ~/.claude-cloud/setup/<project>.sh
bash scripts/render-setup.sh --op --name <project>   # also installs the pinned 1Password CLI
```

The setup script runs before the environment's variables exist (doc), so it reads none and writes no `.env`.
It runs in `/home/user`, outside the repository, so its dependency step records `deps: skipped` there
(measured 2026-12-04) and the session hook installs them. It records
each result in `/var/tmp/claude-cloud-setup.status`, which the session hook prints. It exits 0 even when an
install fails, because a non-zero exit can stop the session from starting (doc). The result is cached about 7
days and rebuilt when the script or the allowed hosts change (doc). Paste the rendered file's text into the
field with `fill`: it holds no secret.

### 1Password domains

With `--op` or any `op` command, set **Limited**, keep package managers checked and add:

```text
*.1password.com
*.1passwordservices.com
*.1passwordusercontent.com
cache.agilebits.com
```

For a European or Canadian account, replace `.com` with `.eu` or `.ca` in the first and third. These come from
1Password's firewall list (https://support.1password.com/ports-domains/), and none of them appears in the
cloud's default allowlist. The minimum set `op` needs is **not measured** and not documented.

### The session hook

The hook installs the lockfile's dependencies, checks `op run`, and starts services. Copy
`scripts/session-start-template.sh` to `scripts/cloud-session-start.sh` in the repo, commit it, and
register it in the repo's `.claude/settings.json`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume",
        "hooks": [{ "type": "command", "command": "bash \"$CLAUDE_PROJECT_DIR\"/scripts/cloud-session-start.sh" }]
      }
    ]
  },
  "env": { "CLAUDE_CLOUD_SERVICES": "postgresql redis" }
}
```

Leave `env` out when the repo needs no service or other setting; the script's header lists them. The hook
exits at once unless `CLAUDE_CODE_REMOTE=true`. It runs in a session with one repository, not in one with
several or in a project's cloud threads (doc). Claude Code cancels it after 600 s unless the hook entry sets
`timeout` (doc).

### Secrets in commands: `op run`

Commit a `.env.op` that holds references, never values:

```text
DATABASE_URL=op://<dev vault>/<item>/<field>
```

```bash
op run --env-file .env.op -- <command>
op run --environment <environment-id> -- <command>   # a 1Password Environment instead; CLI 2.41.0 or later
```

`op run` gives the values to that command's process only and masks them in its output. Tell the session to
wrap the commands that need them (in the repo's `CLAUDE.md` or the runbook). Add `.env.op` to the repo
with `git add -f` if `.gitignore` covers `.env*`.

### The environment id

`/remote-env`, run by the person in a local Claude Code session, saves the picked environment's id as
`remote.defaultEnvironmentId` in the user settings (`$CLAUDE_CONFIG_DIR/settings.json`, default
`~/.claude/settings.json`) (doc). Copy that id into the repo's `.claude/settings.json` to tie the repo to it,
and run `/remote-env` again if the user-level default should stay on another one. `claude --cloud
--environment` takes only self-hosted `ccpool_` ids (doc). `bash scripts/task.sh --check` shows which id
applies in a repo.

Creating or editing an environment spends no credits. Running a session does.

## 4. Save and read back

Closing a dialog with unsaved changes (Escape, for example) asks to confirm «Descartar» / "Discard" (seen on
the creation dialog). Confirm it when you mean to drop the changes, as after a failed `fill-env-secrets.sh` or a wrong paste; the
dialog stays open until you do.

claude.ai asks for a recent login before it saves network access or the setup script. A 403 `Sign in again
to change what this environment runs or can reach` means nothing was saved: close the dialog, ask the person
to sign out and in again on the profile, and save soon after. Do not work around it.

Save the dialog. Close it and open the settings again, then read each field back: repo, network mode and
domain list, the setup script, the variable **names** and the non-secret values. A field that did not come
back is not set. Fix it before you go on.

- **Variables and domains:** read the field with `.inputValue()` in `eval`.
- **Setup script:** the editor is virtualized, so `innerText` returns only the visible lines (a test lost the
  first four). Compare the size shown (for example «1,3 KB») and the line count («N líneas») with the rendered
  file (`wc -c`, `wc -l`).
- Never read back a secrets field with a snapshot (`environment-variables.md`).

## Delete an environment

«Archivar entorno» / "Archive environment" is the only removal. It asks «¿Archivar <name>?» / "Archive
<name>?" and **cannot be undone**. Archive only an environment you created in this task, and only when the
person asked for it.

## 5. Final check

Report to the person: the environment name, each field and what it holds (names only for variables), and that
the first-run test is next (`verify-and-diagnose.md`). Close the browser session.
