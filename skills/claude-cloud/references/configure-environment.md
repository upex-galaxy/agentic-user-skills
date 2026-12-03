# Configure the cloud environment yourself

Procedure for a session that needs variables and a setup script in its Claude Code cloud environment and
sets them up on its own. Do not ask the person to click through claude.ai. Steps 1 to 4 do the work, step 5
reads it back. The variable rules are in `environment-variables.md`, the first-run test is in
`verify-and-diagnose.md`.

Everything here is what a first run and a live test measured on 2026-12-02. The claude.ai UI changes: when a
label or a control is not where this says, work from the snapshot and trust it over this file.

**Labels follow the account's language.** The names below are the Spanish ones a live test saw, with the
English guess after a slash. Match by role and by what the control does, not by exact text.

## 1. Get access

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
5. A settings dialog that holds or will receive secrets stays open only while you work in it, never while you
   wait on another agent or the person. Before `scripts/fill-env-secrets.sh`, the focus must be in the
   "Environment variables" textarea: the script refuses (exit 9) to paste anywhere else, and it replaces the lines
   of the names it pastes. Its exit codes are in
   `environment-variables.md`.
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
| Network | «Limitado con gestores de paquetes» / package managers only (the default) covers installs. Add a **custom list** («Dominios permitidos» / allowed domains, one domain per line) for the few extra domains the work needs. **Full** only when a binary comes from a domain you cannot list | The project's real needs, not a guess |
| Setup script | The rendered template (below), pasted with `fill` or uploaded with «Elegir archivo» / "Choose file" | `scripts/render-setup.sh` |
| Environment variables | The non-secret ones, `NAME=value` per line | `environment-variables.md` |
| Network secrets | Secrets, in the native section (preferred over the variables field) | `environment-variables.md` |

Render the setup script from the names the project's code reads, normally the names in `.env.example`:

```bash
bash scripts/render-setup.sh --names-file .env.example --name <project>   # prints ~/.claude-cloud/setup/<project>.sh
```

`--names A,B,C` takes names directly. The script holds names only. It installs bun when missing, runs
`bun install --frozen-lockfile`, and writes `.env` only if none exists, copying the listed variables that the
environment carries and skipping empty ones. It prints counts, never values. The result is cached about 7
days. Changing the script or a variable rebuilds it. Paste the rendered file's text into the field with
`fill`: it holds no secret.

Setting the default environment: `claude --cloud --environment` only takes self-hosted `ccpool_` ids. Pick the
default with `/remote-env` or with the selector on claude.ai/code. Creating or editing an environment spends
no credits. Running a session does.

## 4. Save and read back

Closing a dialog with unsaved changes (Escape, for example) asks to confirm «Descartar» / "Discard" (seen on
the creation dialog). Confirm it when you mean to drop the changes, as after a failed `fill-env-secrets.sh`; the
dialog stays open until you do.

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
