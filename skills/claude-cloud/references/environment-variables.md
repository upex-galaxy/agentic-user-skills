# Which variables the agent sets, and the secrets variant

claude.ai warns that anyone who can use the environment can read its "Environment variables" field. That
sets the rule.

## The rule

| Kind | Examples | Who puts it in the field |
|---|---|---|
| Not secret | Public base URLs, feature flags, `BASH_DEFAULT_TIMEOUT_MS`, `BASH_MAX_TIMEOUT_MS`, `CLAUDE_CODE_SUBAGENT_MODEL`, public client ids, `NEXT_PUBLIC_*`-style values | The agent, by itself |
| Secret | API keys, tokens, service-role keys, passwords, client secrets, webhook URLs that carry a token | The secrets variant (below) after the person's yes, or the person by hand |

When unsure, treat it as secret. The agent never reads a real `.env` to decide: it works from names
(`.env.example`) and from the person's answer.

Default for secrets: **do not put them in the environment at all.** Prefer a claude.ai connector or a secret
manager the session reaches by itself (`secret-management`). When a secret must be in the environment, the
native «Secretos de red» / "Network secrets" section of the dialog is the preferred place: claude.ai
recommends it for API tokens. The variables field below is the fallback. The secrets variant is for the case where the
person decides the project needs them in the field and accepts that it is visible.

## The secrets variant

Not the default path and never silent. Three conditions, in order.

1. **Warn.** Tell the person, in plain words: the field is visible to everyone who can use this environment;
   which names would go there; that the values go through the clipboard for a moment and are cleared; that
   you will not see them.
2. **Get a yes in this session.** A yes from an earlier session or for another environment does not count.
   No answer is no.
3. **Run the script, never print its input.** `scripts/fill-env-secrets.sh` reads the `.env` inside its own
   process, puts only the listed names on the clipboard through stdin, pastes into the focused field, clears the
   clipboard and reads back **names only**.

Steps, with the session from `configure-environment.md` already open:

1. Open the environment's settings and click inside the empty "Environment variables" field. Take any snapshot
   you need **now**, while the field holds nothing secret. Keep the dialog open only as long as this takes: do
   not leave it open while you hand work to another agent or wait on the person, because focus can leave the
   field and the next paste would land somewhere else.
2. Add the non-secret lines yourself first.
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
| 0 | Pasted, names read back | Save the dialog, close the session |
| 1 | Bad usage, or none of the names is set in the file | Fix the arguments |
| 2 | Paste failed or read-back mismatch; the page holds none of the names | Click the field and retry, or the person pastes by hand |
| 6 | No `CLAUDE_CLOUD_PLAYWRIGHT_PROFILE` | Ask the person to set it |
| 7 | The person did not confirm, or no terminal | Give the person the command to run |
| 8 | No clipboard tool | Set `CLAUDE_CLOUD_CLIP_CMD`, or paste by hand |
| 9 | Focus is not the "Environment variables" textarea in a dialog | Nothing was pasted. Click the field, run again |
| 10 | Paste failed and the page could not be shown clean | Stop. The person checks the page and clears any field holding the names. No snapshot, no screenshot |

After a failed paste the script finds the element that took it. If it holds any of the names it selects all and
deletes, then checks the page no longer contains them. The clipboard is cleared on every exit.

What it guarantees: values appear in no argument, log, file, stdout or snapshot, and the clipboard is cleared
at exit. What it does not: the field itself shows the values to anyone with access, and a clipboard manager on
the machine may keep a copy. Say both when you ask.

Verified live (2026-12-02): `pbcopy` plus `Meta+V` in the variables field pasted, and the value matched. Not
verified live: the real path of `fill-env-secrets.sh` without `--dry-run` (with no terminal it exits 7), and
the label the focus guard reads from the real textarea. Offline tests cover the guard and the cleanup with a fake
`playwright-cli`. A live test with six names pasted into a message box instead of the field (the dialog had
closed); the guard now stops that case with exit 9.
