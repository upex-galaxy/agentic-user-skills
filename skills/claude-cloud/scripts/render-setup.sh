#!/bin/bash
# render-setup.sh --names A,B,C [--names-file FILE] [--name LABEL]
#
# Fills scripts/setup-template.sh with the variable names the cloud setup script may copy into `.env`,
# and writes the result to ~/.claude-cloud/setup/<LABEL>.sh (LABEL defaults to "setup"). Prints that path.
# Names only: it never reads a `.env`, and the output holds no values. --names-file takes one name per
# line (blank lines and `#` comments ignored), for example the names of a `.env.example`.
#
# Exit codes: 0 rendered, 1 bad usage or a name that is not UPPER_SNAKE_CASE.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
OUT_ROOT=${CLAUDE_CLOUD_HOME:-$HOME/.claude-cloud}
names=""; label=setup
while [ $# -gt 0 ]; do
  case "$1" in
    --names) names="$names ${2:-}"; shift 2 ;;
    --names-file)
      [ -f "${2:-}" ] || { echo "names file not found: ${2:-}" >&2; exit 1; }
      names="$names $(sed -e 's/#.*//' -e 's/=.*//' "$2" | tr -s '[:space:]' ' ')"; shift 2 ;;
    --name) label=${2:-}; shift 2 ;;
    *) echo "Usage: render-setup.sh --names A,B,C [--names-file FILE] [--name LABEL]" >&2; exit 1 ;;
  esac
done
names=$(printf '%s' "$names" | tr ',' ' ' | tr -s '[:space:]' ' ' | sed -e 's/^ //' -e 's/ $//')
[ -n "$names" ] || { echo "no variable names given" >&2; exit 1; }
case "$label" in ''|*[!A-Za-z0-9._-]*) echo "bad --name: use letters, digits, . _ -" >&2; exit 1 ;; esac
for n in $names; do
  case "$n" in [A-Z_]*) ;; *) echo "not an UPPER_SNAKE_CASE name: $n" >&2; exit 1 ;; esac
  case "$n" in *[!A-Z0-9_]*) echo "not an UPPER_SNAKE_CASE name: $n" >&2; exit 1 ;; esac
done
mkdir -p "$OUT_ROOT/setup" || exit 1
dest=$OUT_ROOT/setup/$label.sh
sed "s|@NAMES@|$names|" "$HERE/setup-template.sh" > "$dest" && chmod 700 "$dest" || exit 1
echo "$dest"
