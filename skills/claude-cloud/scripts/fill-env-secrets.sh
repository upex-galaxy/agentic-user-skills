#!/bin/bash
# fill-env-secrets.sh --env-file FILE --names A,B,C [--session NAME] [--dry-run]
#
# NOT THE DEFAULT PATH. The agent puts non-secret variables in the environment's "Environment variables"
# field by itself. This script is for secrets only, and only after the person was told the field is visible
# to everyone who can use the environment and said yes in this session.
#
# What it does: reads FILE (a local `.env`) inside this process, keeps only the listed NAMES that are set and
# non-empty, puts the `NAME=value` lines on the clipboard through stdin, presses Meta+V in an already open
# playwright-cli session whose cursor is in that field, and clears the clipboard. Values never appear in
# stdout, stderr, argv, a log or a file. It takes no snapshot or screenshot. It prints names and counts.
#
# Preconditions (the agent does them BEFORE running this, with no secret on screen):
#   1. a playwright-cli session (-s=NAME) is open on the environment's settings, headed, on the profile named
#      by CLAUDE_CLOUD_PLAYWRIGHT_PROFILE;
#   2. the "Environment variables" textarea is focused (click it from a snapshot taken while it is empty).
# After this script, never take a snapshot or screenshot of that dialog. Save the dialog and close the session.
#
# The gate: the script asks "yes" on the terminal device (CLAUDE_CLOUD_ACK_DEVICE, default /dev/tty). With no
# terminal it exits 7 and the person runs the same command in their own terminal. Never point the device at a
# file to answer for the person.
#
# Exit codes: 0 pasted and read back (names match), 1 bad usage or nothing to paste, 2 read-back mismatch or
# paste failed, 6 no profile (CLAUDE_CLOUD_PLAYWRIGHT_PROFILE), 7 the person did not confirm (or no terminal),
# 8 no clipboard tool.
#
# macOS: uses pbcopy. CLAUDE_CLOUD_CLIP_CMD overrides it (a command that reads stdin).
# --dry-run builds and counts the payload, skips the gate, the clipboard and the browser, prints names only.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
source "$HERE/defaults.sh"
envfile=""; names=""; session=""; dry=0
while [ $# -gt 0 ]; do
  case "$1" in
    --env-file) envfile=${2:-}; shift 2 ;;
    --names) names="$names ${2:-}"; shift 2 ;;
    --session) session=${2:-}; shift 2 ;;
    --dry-run) dry=1; shift ;;
    *) echo "Usage: fill-env-secrets.sh --env-file FILE --names A,B,C [--session NAME] [--dry-run]" >&2; exit 1 ;;
  esac
done
names=$(printf '%s' "$names" | tr ',' ' ' | tr -s '[:space:]' ' ' | sed -e 's/^ //' -e 's/ $//')
[ -f "$envfile" ] && [ -n "$names" ] || { echo "need --env-file (an existing file) and --names" >&2; exit 1; }
for n in $names; do
  case "$n" in ''|[!A-Z_]*|*[!A-Z0-9_]*) echo "not an UPPER_SNAKE_CASE name: $n" >&2; exit 1 ;; esac
done

# Build the payload in a variable. Only the listed names; later lines win; surrounding quotes dropped.
payload=""; found=""; count=0
for n in $names; do
  line=$(grep -E "^(export[[:space:]]+)?$n=" "$envfile" | tail -1)
  [ -n "$line" ] || continue
  v=${line#*=}
  case "$v" in \"*\") v=${v#\"}; v=${v%\"} ;; \'*\') v=${v#\'}; v=${v%\'} ;; esac
  [ -n "$v" ] || continue
  payload="${payload}${n}=${v}"$'\n'
  found="$found $n"; count=$((count + 1))
done
[ "$count" -gt 0 ] || { echo "none of the listed names is set in the file" >&2; exit 1; }
found=${found# }

if [ "$dry" = 1 ]; then
  echo "dry-run: $count variables would be pasted: $found"
  exit 0
fi

claude_cloud_require_profile || exit 6
session=${session:-$CLAUDE_CLOUD_PW_SESSION}
clip=${CLAUDE_CLOUD_CLIP_CMD:-pbcopy}
command -v "${clip%% *}" >/dev/null 2>&1 || { echo "no clipboard tool (${clip%% *}); paste these $count variables by hand instead" >&2; exit 8; }

cat >&2 <<MSG
SECRETS VARIANT. Read before answering.
  - This copies $count secret variable(s) into the "Environment variables" field of a Claude Code cloud
    environment: $found
  - claude.ai shows that field to everyone who can use the environment. Anyone with access can read these values.
  - It is not the default. The default keeps secrets out of that field.
  - The values go through the clipboard for a moment (cleared right after). They are not printed or logged.
Type yes to continue, anything else to stop.
MSG
ack=""
IFS= read -r ack < "${CLAUDE_CLOUD_ACK_DEVICE:-/dev/tty}" 2>/dev/null || { echo "no terminal to confirm on: the person must run this command themselves" >&2; exit 7; }
[ "$ack" = yes ] || { echo "not confirmed: nothing copied" >&2; exit 7; }

cd "$HOME/.claude-cloud" 2>/dev/null || { mkdir -p "$HOME/.claude-cloud" && cd "$HOME/.claude-cloud" || exit 1; }
clear_clip() { printf '' | $clip >/dev/null 2>&1; }
trap clear_clip EXIT
printf '%s' "$payload" | $clip || { echo "clipboard write failed" >&2; exit 2; }
payload=""
playwright-cli -s="$session" press Meta+V >/dev/null 2>&1 || { echo "paste key failed (is session $session open and the field focused?)" >&2; exit 2; }
clear_clip

# Read back NAMES only: the eval returns the names found in the focused field, never the values.
got=$(playwright-cli -s="$session" --raw eval "(document.activeElement.value||'').split('\n').map(l=>l.split('=')[0].trim()).filter(Boolean).join(' ')" 2>/dev/null | tr -d '"')
missing=""
for n in $found; do case " $got " in *" $n "*) ;; *) missing="$missing $n" ;; esac; done
if [ -n "$missing" ]; then
  echo "read-back: names missing from the field:$missing. Do not take a snapshot; ask the person to check the field." >&2
  exit 2
fi
echo "pasted $count variables, read back by name: $found"
