# First-run test and diagnosis

The setup script has to run on a real VM once before you trust it. Creating the environment spends no credits.
This test runs a session, so it does. Tell the person before you start it.

## The test

1. Launch one short session on the new environment, from the project's checkout:

   ```bash
   claude --cloud "Run the project's tests (the command in package.json) and report the exit code and the last 20 lines. Do not edit files."
   ```

   The environment must be the default (`/remote-env`) or chosen on claude.ai/code. `--environment` does not
   take `env_` ids.
2. Read the session's first lines in the web UI (or `claude --teleport`). The setup output appears at the start.
3. It passes when: the setup printed `setup: .env written with N variables` (N matches the number of non-empty
   names the environment carries) or `already exists`, `bun install` did not print `failed`, and the test
   command ran with the exit code you expect.

## When it fails

| Symptom | Cause to check | Fix |
|---|---|---|
| `setup: bun install failed` | Network mode blocks the registry, or the lockfile is out of date | Add the registry domain to the Limited list, or commit a fresh lockfile |
| `curl` to install bun fails | `bun.sh` is not on the network list | Add `bun.sh` (and `github.com`), or drop the install line: the image already has bun |
| `.env written with 0 variables` | The names in the list do not match the environment's variable names, or the variables are empty | Compare the names (read-back, names only); fix the list and re-render |
| `.env` is missing the secrets | They were never put in the field (default) | Decide with the person: the secrets variant, or a connector |
| The script runs but the result is stale | Cached up to ~7 days | Change the script or a variable to force a rebuild |
| The session does not start on the right repo | The repo comes from the directory `claude --cloud` runs in | Launch from the repo's checkout |
| Tests need a service or a port the VM lacks | The image has PostgreSQL 16 and Redis 7, but not running | Start them in the setup script or in the test command |
| Setup exceeds ~5 min and is not cached | Heavy install | Trim the script or accept a slower first step |

Read the failure from the session output, change one field, and run the test again. Do not widen the network to
Full to make a failure go away before you know which domain it needs.
