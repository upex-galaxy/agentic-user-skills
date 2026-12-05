# First-run test and diagnosis

The setup script and the session hook have to run on a real VM once before you trust them. Creating the
environment spends no credits. This test runs a session, so it does. Tell the person before you start it.

## The test

1. Launch one short session on the new environment, from the project's checkout, on a pushed branch. Leave out
   the lines for what the repo does not use:

   ```bash
   bash ~/.agents/skills/claude-cloud/scripts/task.sh "Test the environment and report each result as an exit code or a status line. Print no secret value.
   1. Quote the lines that start with 'cloud-session:' from your session context.
   2. Run: op whoami >/dev/null 2>&1; echo \$?
   3. Run: op run --env-file .env.op -- true; echo \$?
   4. Run: op service-account ratelimit, before and after step 3, and report both.
   5. Run the project's tests (the command in package.json); report the exit code and the last 20 lines.
   6. Commit an empty commit and push it to your work branch; report the exit code."
   ```

2. Read the session's answer in the web UI (or `claude --teleport`), and the pushed commit with `git fetch`.
3. It passes when:
   - the `cloud-session:` lines exist (the hook ran) and end the setup with `finished`, with no `FAILED` and no
     `deps: WARNING` you did not accept;
   - every expected name is `set` and `op signed in` appears;
   - `op whoami` and `op run` exit 0;
   - the rate limit use leaves room for the sessions you plan;
   - the tests exit as expected and the push reaches the branch.

## When it fails

| Symptom | Cause to check | Fix |
|---|---|---|
| No `cloud-session:` line | The hook is not registered or not committed on that branch; the session has several repositories or is a project thread (repo hooks do not run there (doc)) | Check `.claude/settings.json` on the pushed branch |
| `setup status unknown` | The environment has no setup script, an older one, or the status file did not survive into the session | Render and paste the current template; change it to force a new run |
| `setup deps: WARNING installed with npm` | Bun did not work behind the proxy, or the lockfile is stale | Accept it, or commit a lockfile the fallback reads |
| `setup deps: skipped, no package.json in /home/user` | Expected: the setup script runs outside the repository | Install in the session hook |
| `op whoami` exits 0 but `op run --environment` exits 9 (`performing an Environment operation`) | The service account has no access to that Environment. `op vault list` tells which token is loaded when the two accounts see different vault counts | A person creates an account in the web wizard with the Environment and replaces the token |
| Saving the environment answers 403 `Sign in again` | The login is not recent enough | The person signs out and in again on the profile |
| `setup deps: FAILED` | Network access blocks the registry, or the lockfile is out of date | Add the registry to Allowed domains, or commit a fresh lockfile |
| `setup op: FAILED to install` | `cache.agilebits.com` is not allowed, or the version does not exist | Add the domain, check `--op-version` |
| `OP_SERVICE_ACCOUNT_TOKEN is NOT set` | The variable is missing or misspelled; an idle session keeps old values until its VM restarts (doc) | Add it (the person), then start a new session |
| `op FAILED to sign in`, or `op run` fails | Expired or revoked token; a blocked 1Password domain; a reference to a vault the account cannot read | `references/environment-variables.md`; add the blocked host |
| A rate limit error | The hourly or daily quota is spent | Resolve once per run (`op run` around the whole command), launch fewer sessions |
| `<service> FAILED to start` | The image has PostgreSQL and Redis stopped (doc) and the start failed | Start it by hand in the session and read the error |
| The setup result is stale | Cached up to ~7 days | Change the script or the allowed hosts |
| The push gets 403 | The session got a bundle, not a clone | Install the Claude GitHub App on the repo (SKILL.md, section 3) |
| The session does not start on the right repo | The repo comes from the directory `claude --cloud` runs in | Launch from the repo's checkout |
| Setup exceeds ~5 min and is not cached | Heavy install | Trim the script, or move the download into the hook, in the background |

Read the failure from the session output, change one field, and run the test again. Do not widen the network to
Full to make a failure go away before you know which domain it needs.

## What a pilot measured

One session on a real VM, 2026-12-04, launched with `task.sh --model` set to a small model, fake values only,
on an existing environment with no setup script:

| Measured | Result |
|---|---|
| Repo `SessionStart` hook and repo settings `env` block | Both applied: the hook's lines arrived as session context and the fake variable was set |
| PostgreSQL and Redis through `CLAUDE_CLOUD_SERVICES` | Both started |
| The rendered setup script, run by hand inside the session | Finished in 4 s: installed `op` 2.43.0 from `cache.agilebits.com` and the dependencies with `bun`, no fallback needed |
| `https://my.1password.com/` and `https://cache.agilebits.com/` | HTTP 200 from that environment. Its network level was not read |
| `op` with a malformed token | Rejected locally, before any request: this proves the binary runs, nothing about sign-in |
| Push from a `task.sh` session, `gh api` on a pull request | First push worked with no 403; `gh api` answered |
| Commits made in the cloud | No attribution trailers |

A second round on 2026-12-04 and 2026-12-05, on an environment with the setup script, its variables and a
real service account with read access to a 1Password Environment:

| Measured | Result |
|---|---|
| Setup script from the environment's field | Installed `op` 2.43.0; the dependency step was skipped in `/home/user` |
| `op whoami` and `op run --environment` | Both exit 0 through the proxy with Limited network, package managers and the four 1Password domains |
| `SessionStart` hook that installs dependencies | A fresh session had `node_modules` before its first command, and the dev server answered HTTP 200 under `op run` |

Still unmeasured: the setup script's cache, the vault route with `.env.op`, the minimum domain list, network
secrets and the rate-limit cost.

