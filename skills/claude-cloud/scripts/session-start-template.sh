#!/bin/bash
# SessionStart hook for Claude Code cloud sessions. Copy it into the repository as
# scripts/cloud-session-start.sh, commit it, and register it in the repo's .claude/settings.json
# (references/configure-environment.md, "The session hook").
#
# The cloud's setup script runs before the environment's variables exist and outside the repository, so
# everything that needs the repo, a variable or a service happens here: report what the setup left, install
# the lockfile's dependencies, check 1Password, run the installs that need credentials, and start
# PostgreSQL or Redis when asked.
#
# It prints status words and variable NAMES, never values. Claude reads its output as session context.
# It always exits 0, and it does nothing outside a cloud session. It runs on every start and resume, so
# whatever CLAUDE_CLOUD_AUTH_INSTALL runs must be safe to repeat.
#
# Settings, each from a variable (the repo settings' `env` block or the environment) or edited here:
#   CLAUDE_CLOUD_OP_ENV_FILE         committed file of NAME=op://vault/item/field references. Default: .env.op
#   CLAUDE_CLOUD_OP_ENVIRONMENT_ID   1Password Environment id for `op run --environment` (CLI 2.41.0+). Default: none
#   CLAUDE_CLOUD_EXPECT_NAMES        variable names the environment should carry; reported as set or NOT set
#   CLAUDE_CLOUD_AUTH_INSTALL        shell command that needs credentials (a private registry install, for
#                                    example). Runs under `op run` when there is a reference source
#   CLAUDE_CLOUD_SERVICES            services to start: "postgresql", "redis". Default: none
#   CLAUDE_CLOUD_INSTALL             set to 0 to skip the dependency install. Default: install from the lockfile
#   CLAUDE_CLOUD_INSTALL_LOG         where that install writes. Default: /tmp/claude-cloud-install.log
[ "${CLAUDE_CODE_REMOTE:-}" = true ] || exit 0
set -u
OP_ENV_FILE=${CLAUDE_CLOUD_OP_ENV_FILE:-.env.op}
OP_ENVIRONMENT=${CLAUDE_CLOUD_OP_ENVIRONMENT_ID:-}
EXPECT=${CLAUDE_CLOUD_EXPECT_NAMES:-}
AUTH_INSTALL=${CLAUDE_CLOUD_AUTH_INSTALL:-}
SERVICES=${CLAUDE_CLOUD_SERVICES:-}
STATUS=${CLAUDE_CLOUD_SETUP_STATUS:-/var/tmp/claude-cloud-setup.status}
LOG=${CLAUDE_CLOUD_AUTH_INSTALL_LOG:-/tmp/claude-cloud-auth-install.log}
INSTALL_LOG=${CLAUDE_CLOUD_INSTALL_LOG:-/tmp/claude-cloud-install.log}
say() { echo "cloud-session: $1"; }

cd "${CLAUDE_PROJECT_DIR:-.}" || { say "FAILED to enter the project directory"; exit 0; }

# 1 · What the setup script left
if [ -f "$STATUS" ]; then
  while IFS= read -r line; do say "setup $line"; done < "$STATUS"
  grep -q '^finished' "$STATUS" || say "setup WARNING: it did not reach its end"
else
  say "setup status unknown: no $STATUS (no setup script, or an older one)"
fi

# Dependencies. The setup script cannot install them: it runs outside the repository.
if [ -f package.json ] && [ "${CLAUDE_CLOUD_INSTALL:-1}" != 0 ]; then
  install=()
  if [ -f bun.lock ] || [ -f bun.lockb ]; then install=(bun install --frozen-lockfile)
  elif [ -f pnpm-lock.yaml ]; then install=(pnpm install --frozen-lockfile)
  elif [ -f package-lock.json ] && [ ! -d node_modules ]; then install=(npm ci)
  fi
  if [ "${#install[@]}" -gt 0 ]; then
    "${install[@]}" > "$INSTALL_LOG" 2>&1 < /dev/null
    rc=$?
    if [ "$rc" = 0 ]; then say "dependencies ok (${install[0]})"; else say "dependencies FAILED (${install[0]}, exit $rc), output in $INSTALL_LOG"; fi
  fi
fi
if [ -f package.json ] && [ ! -d node_modules ]; then
  say "WARNING: package.json but no node_modules; install the dependencies before running anything"
fi

# 2 · Variable names the environment should carry
for n in $EXPECT; do
  case "$n" in ''|[0-9]*|*[!A-Za-z0-9_]*) say "not a variable name in CLAUDE_CLOUD_EXPECT_NAMES, skipped"; continue ;; esac
  if [ -n "${!n:-}" ]; then say "$n is set"; else say "$n is NOT set"; fi
done

# 3 · 1Password. Only reference lines are listed, and only their names.
source_count=0
op_args=()
if [ -n "$OP_ENVIRONMENT" ]; then op_args[${#op_args[@]}]=--environment; op_args[${#op_args[@]}]=$OP_ENVIRONMENT; source_count=1; fi
if [ -f "$OP_ENV_FILE" ]; then
  op_args[${#op_args[@]}]=--env-file; op_args[${#op_args[@]}]=$OP_ENV_FILE; source_count=1
  refs=$(sed -n -E "s/^(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=[\"']?op:\/\/.*/\2/p" "$OP_ENV_FILE" | tr '\n' ' ')
  say "$OP_ENV_FILE references: ${refs:-none}"
fi
op_state=unused
if [ "$source_count" = 1 ] || [ -n "${OP_SERVICE_ACCOUNT_TOKEN:-}" ]; then
  if ! command -v op > /dev/null 2>&1; then op_state=failed; say "op FAILED: the CLI is not installed (render the setup script with --op)"
  elif [ -z "${OP_SERVICE_ACCOUNT_TOKEN:-}" ]; then op_state=failed; say "op FAILED: OP_SERVICE_ACCOUNT_TOKEN is NOT set in the environment"
  elif op whoami > /dev/null 2>&1 < /dev/null; then op_state=ok; say "op signed in"
  else op_state=failed; say "op FAILED to sign in: check the token's expiry and the allowed 1Password domains"; fi
fi

# A sign-in does not prove access to the Environment or the references, so resolve them once.
if [ "$source_count" = 1 ] && [ "$op_state" = ok ]; then
  if op run "${op_args[@]}" -- true > /dev/null 2>&1 < /dev/null; then
    say "op run ok. Secrets are not exported to the shell: wrap each command that needs them in op run"
  else
    op_state=failed; say "op run FAILED: check the account's access to the vault or Environment"
  fi
fi

# 4 · Installs that need credentials. Their output goes to a log, not into the session context.
if [ -n "$AUTH_INSTALL" ]; then
  if [ "$source_count" = 1 ] && [ "$op_state" != ok ]; then
    say "credentialed install skipped: op is not signed in"
  else
    umask 077
    if [ "$source_count" = 1 ]; then op run "${op_args[@]}" -- bash -c "$AUTH_INSTALL" > "$LOG" 2>&1 < /dev/null
    else bash -c "$AUTH_INSTALL" > "$LOG" 2>&1 < /dev/null; fi
    rc=$?
    if [ "$rc" = 0 ]; then say "credentialed install ok"; else say "credentialed install FAILED (exit $rc), output in $LOG"; fi
  fi
fi

# 5 · Services are installed in the image and stopped
for s in $SERVICES; do
  case "$s" in
    postgresql) unit=postgresql ;;
    redis|redis-server) unit=redis-server ;;
    *) say "unknown service in CLAUDE_CLOUD_SERVICES: $s"; continue ;;
  esac
  if service "$unit" start > /dev/null 2>&1 < /dev/null; then say "$unit started"; else say "$unit FAILED to start"; fi
done
exit 0
