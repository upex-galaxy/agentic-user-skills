#!/bin/bash
# Setup script for a Claude Code cloud environment. Paste the rendered copy (scripts/render-setup.sh)
# into the environment's "Setup script" field.
#
# It runs BEFORE the environment's variables exist (and before network secrets are attached), so it only
# installs things that need neither: when rendered with --op, a pinned 1Password CLI. It also runs outside
# the repository (in /home/user), so its dependency step records "skipped" there and the SessionStart hook
# installs them. Everything that reads a variable or calls a service goes in the repo's SessionStart hook
# (scripts/session-start-template.sh).
#
# It always exits 0: a non-zero setup exit can stop the session from starting, and a session launched from a
# terminal would then sit unseen. A failure is printed as FAILED and recorded in the status file, which the
# SessionStart hook shows to the session. The cloud caches the result (~7 days), failures included: change
# this script to force a new run.
set -u
OP_VERSION="@OP_VERSION@" # "v2.43.0", or empty to skip the 1Password CLI
OP_BIN_DIR=${CLAUDE_CLOUD_OP_BIN_DIR:-/usr/local/bin}
STATUS=${CLAUDE_CLOUD_SETUP_STATUS:-/var/tmp/claude-cloud-setup.status}
failed=0

: > "$STATUS" 2>/dev/null || echo "setup: cannot write $STATUS"
record() { echo "setup: $1"; { echo "$1" >> "$STATUS"; } 2>/dev/null; }
run() {
  "$@" < /dev/null && return 0
  echo "setup: '$*' failed (exit $?)"
  return 1
}

bun_install() {
  if [ -f bun.lock ] || [ -f bun.lockb ]; then run bun install --frozen-lockfile; else run bun install --no-save; fi
}
npm_install() {
  if [ -f package-lock.json ]; then run npm ci; else run npm install --no-package-lock; fi
}
pnpm_install() {
  if [ -f pnpm-lock.yaml ]; then run pnpm install --frozen-lockfile; else run pnpm install --no-lockfile; fi
}

# Bun ships with the image, but its package fetching has known trouble behind the cloud's security proxy,
# so a failed install falls back to another package manager and says so.
install_deps() {
  local order first m used=""
  ROOT=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
  cd "$ROOT" 2>/dev/null || { record "deps: FAILED, cannot enter $ROOT"; failed=1; return; }
  if [ ! -f package.json ]; then record "deps: skipped, no package.json in $ROOT"; return; fi
  if [ -f pnpm-lock.yaml ]; then order="pnpm npm"
  elif [ -f package-lock.json ]; then order="npm bun"
  else order="bun npm pnpm"; fi
  first=${order%% *}
  for m in $order; do
    command -v "$m" > /dev/null 2>&1 || { echo "setup: $m not found"; continue; }
    if "${m}_install"; then used=$m; break; fi
  done
  if [ -z "$used" ]; then record "deps: FAILED with every package manager tried ($order)"; failed=1
  elif [ "$used" = "$first" ]; then record "deps: ok ($used)"
  else record "deps: WARNING installed with $used because $first did not work; versions may differ from the lockfile"; fi
}

# 1Password's server install, with a pinned version so it needs only cache.agilebits.com.
install_op() {
  local tmp url
  if command -v op > /dev/null 2>&1 && [ "v$(op --version 2>/dev/null)" = "$OP_VERSION" ]; then
    record "op: ok ($OP_VERSION already installed)"; return
  fi
  url=https://cache.agilebits.com/dist/1P/op2/pkg/$OP_VERSION/op_linux_amd64_$OP_VERSION.zip
  tmp=$(mktemp -d) || { record "op: FAILED, no temp directory"; failed=1; return; }
  if run curl -sSf --max-time 120 -o "$tmp/op.zip" "$url" && run unzip -oq "$tmp/op.zip" -d "$OP_BIN_DIR" && [ -x "$OP_BIN_DIR/op" ]; then
    record "op: ok ($OP_VERSION)"
  else
    record "op: FAILED to install $OP_VERSION (is cache.agilebits.com in the environment's allowed domains?)"; failed=1
  fi
  rm -rf "$tmp"
}

[ -z "$OP_VERSION" ] || install_op
install_deps

if [ "$failed" = 0 ]; then record "finished"
else record "finished WITH FAILURES (exit 0 on purpose, so the session still starts)"; fi
exit 0
