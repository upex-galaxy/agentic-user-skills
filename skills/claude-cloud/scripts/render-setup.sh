#!/bin/bash
# render-setup.sh [--op] [--op-version X.Y.Z] [--name LABEL]
#
# Fills scripts/setup-template.sh and writes the result to ~/.claude-cloud/setup/<LABEL>.sh (LABEL defaults
# to "setup"). Prints that path. --op adds the install of the 1Password CLI at the pinned version below;
# --op-version picks another one (and implies --op).
#
# The setup script runs before the environment's variables exist, so it takes no variable names any more.
# The old --names and --names-file options are accepted and ignored, with a line on stderr.
#
# Exit codes: 0 rendered, 1 bad usage.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
OUT_ROOT=${CLAUDE_CLOUD_HOME:-$HOME/.claude-cloud}
OP_PINNED=2.43.0
USAGE="Usage: render-setup.sh [--op] [--op-version X.Y.Z] [--name LABEL]"
op=""; label=setup
while [ $# -gt 0 ]; do
  case "$1" in
    --op) op=${op:-$OP_PINNED}; shift ;;
    --op-version) [ $# -ge 2 ] || { echo "$USAGE" >&2; exit 1; }; op=${2#v}; shift 2 ;;
    --name) [ $# -ge 2 ] || { echo "$USAGE" >&2; exit 1; }; label=$2; shift 2 ;;
    --names|--names-file)
      echo "ignored: $1. The setup script runs before the variables exist and no longer writes .env; read variables in the SessionStart hook (scripts/session-start-template.sh)" >&2
      shift; [ $# -eq 0 ] || shift ;;
    *) echo "$USAGE" >&2; exit 1 ;;
  esac
done
case "$label" in ''|*[!A-Za-z0-9._-]*) echo "bad --name: use letters, digits, . _ -" >&2; exit 1 ;; esac
if [ -n "$op" ]; then
  printf '%s\n' "$op" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || { echo "bad --op-version: expected X.Y.Z" >&2; exit 1; }
  op=v$op
fi
mkdir -p "$OUT_ROOT/setup" || exit 1
dest=$OUT_ROOT/setup/$label.sh
sed "s|@OP_VERSION@|$op|" "$HERE/setup-template.sh" > "$dest" && chmod 700 "$dest" || exit 1
echo "$dest"
