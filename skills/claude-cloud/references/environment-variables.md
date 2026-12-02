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
   you need **now**, while the field holds nothing secret.
2. Add the non-secret lines yourself first.
3. Run:

   ```bash
   bash scripts/fill-env-secrets.sh --env-file <path to the project .env> --names A_KEY,B_TOKEN --session "$S"
   ```

   Run it with `--dry-run` first: it counts and lists names and touches neither the clipboard nor the browser.
4. The script asks `yes` on the terminal device. With no terminal (an agent's shell) it exits 7: give the
   person the exact command to run in their own terminal. **Never** point `CLAUDE_CLOUD_ACK_DEVICE` at a file or
   answer for them: the prompt is the person's yes.
5. After a pasted-and-read-back exit 0, save the dialog and close the session. **Take no snapshot and no
   screenshot of that dialog** and do not use `fill`, `type` or `eval` that echoes the field. The names read back
   are the proof.
6. Delete `~/.claude-cloud/.playwright-cli/` snapshots from the session, and tell the person which names were
   set and that the field shows them.

What it guarantees: values appear in no argument, log, file, stdout or snapshot, and the clipboard is cleared
at exit. What it does not: the field itself shows the values to anyone with access, and a clipboard manager on
the machine may keep a copy. Say both when you ask.

Verified live (2026-12-02): `pbcopy` plus `Meta+V` in the variables field pasted, and the value matched. Not
verified live: the real path of `fill-env-secrets.sh` without `--dry-run` (with no terminal it exits 7). If the
paste fails the script exits 2 and the person pastes by hand.
