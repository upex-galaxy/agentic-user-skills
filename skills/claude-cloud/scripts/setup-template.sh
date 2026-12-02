#!/bin/bash
# Setup script for a Claude Code cloud environment. Paste the rendered copy (scripts/render-setup.sh)
# into the environment's "Setup script" field. It runs once on the VM and the result is cached (~7 days).
#
# It installs bun when missing, installs the lockfile's dependencies, and writes a `.env` only when none
# exists, copying the variables the environment already carries, from a fixed list of NAMES. Empty or unset
# names are skipped. It prints counts, never values.
set -u
NAMES="@NAMES@"

command -v bun >/dev/null 2>&1 || { curl -fsSL https://bun.sh/install | bash; export PATH="$HOME/.bun/bin:$PATH"; }
ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT" || exit 0
if [ -f package.json ]; then
  bun install --frozen-lockfile || echo "setup: bun install failed (exit $?)"
fi

if [ ! -f .env ]; then
  umask 077
  : > .env
  written=0
  for n in $NAMES; do
    v="${!n-}"
    [ -n "$v" ] || continue
    case "$v" in
      *\'*) esc=${v//\\/\\\\}; esc=${esc//\"/\\\"}; esc=${esc//\$/\\\$}; printf '%s="%s"\n' "$n" "$esc" >> .env ;;
      *) printf "%s='%s'\n" "$n" "$v" >> .env ;;
    esac
    written=$((written + 1))
  done
  echo "setup: .env written with $written variables"
else
  echo "setup: .env already exists, left untouched"
fi
exit 0
