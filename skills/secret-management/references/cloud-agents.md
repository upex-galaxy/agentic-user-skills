# Secrets for cloud agent sessions

Contents: the four routes, the recipe, the steps a person does, the files in the repo, rate limits, a leak,
the route without 1Password, and what is unverified.

This file decides where the secrets of a Claude Code cloud session live. How the cloud environment itself
is created, edited, launched and tested belongs to the `claude-cloud` skill: load it for that.

Sources: `https://code.claude.com/docs/en/cloud-environments` and `https://www.1password.dev/`, read on
2026-12-04. A line marked **inferred** is reasoning from those pages, and **undocumented** means they do not
say. Nothing in this recipe has been run on a cloud VM: pilot it with a fake secret first.

Company secrets: before one goes into a personal cloud environment or a personal vault, the person
confirms that the company permits it.

## The four routes

| | 1Password plugin or MCP | `op` with a service account | Plaintext environment variables | Claude network secrets |
|---|---|---|---|---|
| Works in a cloud session | No (**inferred**: it runs inside the desktop app) | Expected to (**untested** through Claude's proxy) | Yes | Yes, for HTTP requests to listed hosts |
| The value enters the VM | Does not apply | Yes, and so does the token | Yes | No |
| The agent can read it | Names through the MCP; a mounted `.env` is readable | Yes, everything the token reaches | Yes | No |
| Upkeep | Local only | One variable per environment, rotation in one place | A copy per environment | Added by hand; delete and add again to change |
| If it leaks | No token to leak | Everything granted, until revoked, then rotate each reachable secret | Rotate each key at its provider | The key stays outside the VM; a session can still use it against the listed hosts |
| Access record | 1Password | Usage report per service account | None | Not checked |

## The recipe

**Network secrets first, then one read-only service account for the rest.**

1. **Every API key that travels in a request header goes in a network secret.** The agent proxy adds it
   after the request leaves the VM. Available on Pro, Max, Ultra, Team and Enterprise, in Anthropic-hosted
   environments, for APIs reachable from the internet. Listed hosts are reachable whatever the network
   level. The proxy never attaches one to GitHub, `api.anthropic.com`, the public package registries
   (`registry.npmjs.org`, `jsr.io`, `npm.jsr.io`, `pypi.org`, `files.pythonhosted.org`, `index.crates.io`,
   `proxy.golang.org`), setup script requests or telemetry export. **Inferred:** it cannot serve a database
   URL, nor the `op` token, which the CLI uses on the client side.
2. **One service account per repo or group of repos, read-only**, over a development vault or a 1Password
   Environment. Production stays out (`SKILL.md`, rule 8).
3. **`OP_SERVICE_ACCOUNT_TOKEN` is the only secret variable** in the environment. It is plain text there:
   anyone who uses the environment can read it, and so can the agent. What `op` adds is one source, a
   narrow scope, rotation, revocation and a usage report.
4. **The setup script installs `op`; everything that needs the token runs later.** The setup script runs
   before the environment's variables are set. Its disk is cached, so the install is reused.
5. **The repo holds references** (`.env.op`) and wraps commands with `op run`.

Prefer `op run` to `op inject`: `op run` gives the values only to the child process and masks them in its
output, while `op inject` writes a file with the values onto the VM's disk, which is kept when an idle VM
pauses. Use `op inject` only for a tool that demands the file. Masking is not protection
(`principles.md`).

## Steps a person does

The AI can prepare the files in the next section and a table of variable names. These steps are the
person's, and no value or token goes through chat.

1. Confirm the company permits it, if any secret belongs to a company.
2. On 1Password.com, create a custom vault such as `myapp-cloud`, or an Environment, holding development
   values only. A service account cannot open the Personal, Private, Employee or default Shared vault.
3. Create the service account in the wizard (**Developer**, **Directory**, **Other** under Infrastructure
   Secrets Management, **Create a Service Account**). Give read access to that vault or Environment only.
   Access cannot be changed afterwards. Environments need the wizard, and service accounts read them only.
   Vaults alone can also be done with the CLI:

   ```bash
   op service-account create "myapp-cloud" --expires-in 90d --vault myapp-cloud:read_items
   ```

   `90d` is an example. Save the token in 1Password at once (it is shown once) and note the expiry date.
4. At [claude.ai/code](https://claude.ai/code), open the cloud environment for this repo.
5. **Network secrets**, **Add secret**, once per header API key: keep the type **Bearer**, fill in
   **Allowed websites** with the API's hosts, and set the header row (name, prefix, and the key as value).
   On Team and Enterprise with the Admin or User role the form is shorter (one host, no wildcard). On a
   shared environment an Owner adds the secret.
6. **Environment variables**: add `OP_SERVICE_ACCOUNT_TOKEN=` and paste the token. It is the only secret
   line.
7. **Network access**: **Limited**, **Allow package managers** checked, and in **Allowed domains**:

   ```text
   *.1password.com
   *.1passwordservices.com
   cache.agilebits.com
   ```

   An account on `.eu` or `.ca` uses that variant of `*.1password.com`. None of these is in Claude's
   default list. 1Password's firewall list also names `*.1passwordusercontent.com`: add it if a request is
   blocked. The minimum set for `op` alone is **undocumented**.
8. **Setup script**: paste the block below, then save.
9. Commit the repo files below, start a new session and ask it to run one command through `op run`. Judge
   by exit code. Then run `op service-account ratelimit` to see what that start cost.

Setup script, with the version pinned (2.43.0 was the latest stable on 2026-12-04; service accounts need
2.18.0 or later and `op run --environment` needs 2.41.0 or later):

```bash
#!/bin/bash
set -euo pipefail
v=v2.43.0
curl -sSfo /tmp/op.zip "https://cache.agilebits.com/dist/1P/op2/pkg/$v/op_linux_amd64_$v.zip"
unzip -od /usr/local/bin/ /tmp/op.zip op
rm /tmp/op.zip
op --version
```

A script that exits non-zero shows up as a failed or incomplete session start, which is what you want when
`op` is missing.

## Files in the repo

`.env.op` holds references only and is safe to commit (`1password-setup.md`, section 5):

```bash
DB_PASSWORD=op://myapp-cloud/postgres/password
LOG_LEVEL=debug
```

```bash
op run --env-file=.env.op -- <command>          # vault items
op run --environment <environment-id> -- <command>   # a 1Password Environment, by ID
```

A `SessionStart` hook reports whether the token works. In `.claude/settings.json`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume",
        "hooks": [{ "type": "command", "command": "bash \"$CLAUDE_PROJECT_DIR\"/scripts/cloud-secrets-check.sh" }]
      }
    ]
  }
}
```

`scripts/cloud-secrets-check.sh`:

```bash
#!/bin/bash
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0   # cloud sessions only
if [ -z "${OP_SERVICE_ACCOUNT_TOKEN:-}" ]; then
  echo "secrets: OP_SERVICE_ACCOUNT_TOKEN is not set"
elif op user get --me >/dev/null 2>&1; then
  echo "secrets: ready, run commands as: op run --env-file=.env.op -- <command>"
else
  echo "secrets: op cannot sign in (token, expiry, allowed domains or rate limit)"
fi
```

It prints a status line and no value. Keep resolved values out of `$CLAUDE_ENV_FILE`: writing them there
puts them in a file. Repo hooks do not run in a session with several repositories, nor in a project's cloud
thread, so a command must still work when run through `op run` by hand.

## Rate limits

A fleet shares one daily quota per 1Password account: 1,000 requests on Individual and Families, 5,000 on
Teams, 50,000 on Business. The hourly limits and the checks are in `ci.md`, section "Rate limits".

How many requests one `op run` costs is **undocumented**. As a pessimistic estimate at 3 reads per
reference (the documented cost of `op read` by name), 20 references cost 60 reads, and about 16 resolutions
use up 1,000. Measure with `op service-account ratelimit`, keep `.env.op` short, and resolve once around a
long command instead of once per small one.

## If something leaks

| What leaked | A person does |
|---|---|
| The service account token | Revoke it on 1Password.com (**Developer**, **Service accounts**, **Revoke Token**; it takes effect at once). Then rotate **every secret it could read** at its provider. Create a new account or token and replace the variable. Check the usage report |
| A secret the token resolved | Rotate it at the provider, edit the item (`1password-setup.md`, "Rotate") |
| A plaintext environment variable | Rotate that key at its provider, then replace the line |
| Misuse through a network secret | Delete the secret from the environment, rotate the key at the provider, add the new one |

A running session keeps the variables it last read until its VM is restored or rebuilt, so revoke at the
source rather than only editing the environment.

## Without 1Password

Use network secrets wherever the key travels in a header. Put the rest in the environment variables field of
a **personal** environment, with development keys that have a spending cap and are cheap to rotate. In an
organization's shared environment every member can read that field. For a project with only a few HTTP API
keys, network secrets alone expose less than `op` does.

## Unverified

- `op` through Claude's security proxy, the domain list in step 7, and the setup script and hook above.
- The cost of `op run` against the rate limits.
- What a client does when it insists on a key variable and the key is a network secret.
