# CI

Contents: the documented pattern for GitHub Actions, the service account, rate limits (also for agent
sessions), and what is not documented.

Source: the 1Password documentation for service accounts and GitHub Actions
(`https://www.1password.dev/ci-cd/github-actions`) and the README of `1password/load-secrets-action`.
This file covers GitHub Actions only. For another CI system, check the official docs. For cloud agent
sessions, read `cloud-agents.md`.

## The pattern

One repository secret, `OP_SERVICE_ACCOUNT_TOKEN`, plus the action `1password/load-secrets-action`. The
action turns `op://` references into values, as step outputs (`export-env: false`, the form the README
calls recommended) or as environment variables (`export-env: true`). Values that appear in logs are masked.
When a secret rotates in 1Password, nothing changes in GitHub.

```yaml
# .github/workflows/test.yml
on: push
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Load secrets
        id: load_secrets
        uses: 1password/load-secrets-action@v5
        env:
          OP_SERVICE_ACCOUNT_TOKEN: ${{ secrets.OP_SERVICE_ACCOUNT_TOKEN }}
          DB_PASSWORD: op://myapp-ci/postgres/password
      - name: Run tests
        run: ./run-tests.sh
        env:
          DB_PASSWORD: ${{ steps.load_secrets.outputs.DB_PASSWORD }}
```

The README shows `@v5` and the documentation page shows `@v4`. Pin the tag your team tested.

## The service account

| Fact | Detail |
|---|---|
| Who creates it | Owners and administrators by default. Up to 100 per account. |
| What it cannot read | The built-in Personal, Private and Employee vaults, and the default Shared vault. Put CI secrets in a custom vault, for example `myapp-ci`. |
| Permissions | Can be read-only. Access to vaults and Environments is **fixed at creation**. To change it, create another service account and replace the token. |
| Environments | Read access only, and only the web wizard grants it. |
| CLI | Needs 1Password CLI 2.18.0 or later for service accounts, and 2.41.0 or later for `op run --environment`. |
| Visibility | A usage report shows what each service account accessed. |

### Create it

| Route | Grants vaults | Grants Environments |
|---|---|---|
| Web wizard on 1Password.com | Yes | Yes |
| `op service-account create` (checked on CLI 2.42) | Yes, with `--vault` | No |
| Desktop app | Service accounts cannot be created there. Its **Developer** page creates Environments | |

The wizard opens at
`https://start.1password.com/developer-tools/infrastructure-secrets/serviceaccount/?source=dev-portal`, or
through **Developer**, **Directory**, **Other** under Infrastructure Secrets Management, **Create a Service
Account**. The person runs its four steps (seen on 2026-12-05):

1. **Set up your service account.** Type a name.
2. **Vault access.** Pick the vaults, or none. Leave **Allow creation of new vaults** unchecked. Personal
   vaults are not listed.
3. **Environment access.** Check each Environment. The permission shows as **Read** and cannot be changed.
4. **Create Account**, then **Save in 1Password**. The token is shown once.

The account page then lists the vault and Environment counts. A token that signs in but has no access to the
Environment fails on `op run --environment` with `you do not have the right permissions to perform this
action: performing an Environment operation`.

The CLI route, for vaults only:

```bash
op service-account create "myapp-ci" --expires-in 90d --vault myapp-ci:read_items
```

`90d` is an illustrative duration. The flag syntax comes from the documentation. The person runs this,
and the token it prints never goes into chat.

## Rate limits

| Limit | Individual and Families | Teams | Business |
|---|---|---|---|
| Reads per hour, per service-account token | 1,000 | 1,000 | 10,000 |
| Writes per hour, per service-account token | 100 | 100 | 1,000 |
| Per day, per account (reads and writes together) | 1,000 | 5,000 | 50,000 |

Going over returns HTTP 429. Load fewer references per run, or wait for the window to reset.

### Agent sessions spend the same quota

The daily limit is per 1Password account, shared by every service account in it. **A fleet of agent sessions
that resolve secrets on many commands can exhaust it**, and CI then fails too until the 24-hour window
resets. Another service account gives a new hourly limit and the same daily one.

- `op service-account ratelimit` shows used and remaining requests for the account set in
  `OP_SERVICE_ACCOUNT_TOKEN`, or for one named as an argument.
- Some commands cost several requests: `op read` costs 3 reads, 1 with item and vault IDs. The cost of
  `op run` is not documented, so measure it.
- `--expires-in` (seconds, minutes, hours, days or weeks) on `op service-account create` gives a token that
  ends by itself. Give a token that an agent can reach an expiry.

## Rules for CI

- Give the token only to the job that needs it, not to the whole workflow.
- Give CI its own vault with the fewest items and read-only access. Do not reuse a developer vault.
- Never put the service account token in chat or in a file. It goes in the CI secret store.
- A token expiry (`--expires-in`) means you will have to rotate it on a date. Write the date down.
- Treat any job that runs untrusted code (for example from a pull request) as able to read what its
  environment holds. That is general CI reasoning, not a statement from the 1Password documentation.

## Not documented, so do not rely on it

1Password does not document, in the pages used for this skill, whether the action installs the `op` binary,
what the default of `export-env` is, whether each secret counts against the rate limit, or how pull
requests from forks behave. Test those on a throwaway workflow before you depend on them.
