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
# The focus guard: after the yes and BEFORE the clipboard is touched, the script asks the page what has focus
# (tag, role, whether it is inside a [role=dialog], accessible label; never a value). It pastes only into a
# <textarea> inside a dialog labelled "Variables de entorno" or "Environment variables" (the UI follows the
# account's language). CLAUDE_CLOUD_ENV_FIELD_LABEL adds one more accepted label (a case-insensitive substring).
# Anything else (a message box, a page body) exits 9 with the clipboard untouched and nothing pasted.
#
# After a failed paste the script reads which element took it. If that element holds any of the names it
# selects all and deletes, then checks that the page no longer contains `NAME=` for any name (it prints only
# "clean" or "dirty" internally, never a value). Nothing is snapshotted or screenshotted.
#
# Exit codes:
#   0  pasted and read back (names match)
#   1  bad usage or nothing to paste
#   2  paste failed or read-back mismatch; the pasted text is gone from the page (or never landed)
#   6  no profile (CLAUDE_CLOUD_PLAYWRIGHT_PROFILE)
#   7  the person did not confirm (or no terminal)
#   8  no clipboard tool
#   9  focus guard: the focused element is not the "Environment variables" textarea in a dialog; nothing pasted,
#      clipboard untouched
#  10  paste failed AND the page could not be shown clean: the person must check the page and clear any field
#      that holds the pasted names before anything is sent. The clipboard is still cleared.
# The clipboard is cleared on every exit after the script touched it.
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
    *) echo "Usage: fill-env-secrets.sh --env-file FILE --names A,B,C [--session NAME] [--dry-run]. Exit: 0 pasted, 1 usage, 2 paste failed (page clean), 6 no profile, 7 not confirmed, 8 no clipboard tool, 9 focus is not the Environment variables textarea (nothing pasted), 10 paste failed and page not shown clean (person must check)" >&2; exit 1 ;;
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
pw() { playwright-cli -s="$session" "$@"; }

# Focus guard. Describes the focused element with no value, then decides in bash. Runs BEFORE the clipboard.
desc=$(pw --raw eval "(()=>{/*focus-check*/const e=document.activeElement;if(!e)return 'none';let l=e.getAttribute('aria-label')||'';if(!l){l=(e.getAttribute('aria-labelledby')||'').split(' ').map(i=>(document.getElementById(i)||{}).textContent||'').join(' ')}if(!l.trim()&&e.labels&&e.labels[0]){l=e.labels[0].textContent||''}return [e.tagName,e.getAttribute('role')||'',e.closest('[role=dialog]')?'dialog':'nodialog',l.trim().replace(/\\s+/g,' ').replace(/[|\"]/g,'')].join('|')})()" 2>/dev/null | tr -d '"')
IFS='|' read -r f_tag f_role f_dlg f_label <<EOF_DESC
$desc
EOF_DESC
f_label_lc=$(printf '%s' "$f_label" | tr '[:upper:]' '[:lower:]')
want_lc=$(printf '%s' "${CLAUDE_CLOUD_ENV_FIELD_LABEL:-}" | tr '[:upper:]' '[:lower:]')
label_ok=0
case "$f_label_lc" in *"variables de entorno"*|*"environment variables"*) label_ok=1 ;; esac
[ -n "$want_lc" ] && case "$f_label_lc" in *"$want_lc"*) label_ok=1 ;; esac
if [ "$f_tag" != TEXTAREA ] || [ "$f_dlg" != dialog ] || [ "$label_ok" != 1 ]; then
  echo "focus guard: the focused element is not the Environment variables textarea in a dialog (tag=${f_tag:-?} role=${f_role:-none} ${f_dlg:-?} label='${f_label:-}'). Nothing was copied or pasted. Click inside the field and run again; set CLAUDE_CLOUD_ENV_FIELD_LABEL if the label differs." >&2
  exit 9
fi

clear_clip() { printf '' | $clip >/dev/null 2>&1; }
trap clear_clip EXIT
printf '%s' "$payload" | $clip || { echo "clipboard write failed" >&2; exit 2; }
payload=""

# After a failed paste: find what took it, empty it if it holds a name, prove the page holds none.
names_js="[$(for n in $found; do printf '"%s",' "$n"; done | sed 's/,$//')]"
recover_failed_paste() {
  local loc cleared verdict
  loc=$(pw --raw eval "(()=>{/*locate*/const N=$names_js;const e=document.activeElement;if(!e)return 'none|0';const t=(e.value!==undefined?e.value:e.textContent)||'';return e.tagName+'|'+(N.some(n=>t.includes(n+'='))?1:0)})()" 2>/dev/null | tr -d '"')
  case "$loc" in
    *'|1')
      echo "the paste landed in <${loc%%|*}>, not only in the field; emptying that element" >&2
      pw press Meta+A >/dev/null 2>&1 && pw press Backspace >/dev/null 2>&1 || cleared=fail
      ;;
  esac
  verdict=$(pw --raw eval "(()=>{/*verify*/const N=$names_js;let t=document.body?document.body.innerText:'';document.querySelectorAll('textarea,input,[contenteditable]').forEach(x=>{t+='\\n'+(x.value!==undefined&&x.value!==''?x.value:x.textContent)});return N.some(n=>t.includes(n+'='))?'dirty':'clean'})()" 2>/dev/null | tr -d '"')
  if [ "${cleared:-}" = fail ] || [ "$verdict" != clean ]; then
    echo "the pasted names may still be on the page. Do NOT send anything and take no snapshot: ask the person to check the page and clear any field that holds them." >&2
    return 1
  fi
  return 0
}

fail_paste() {
  echo "$1" >&2
  recover_failed_paste || exit 10
  exit 2
}

pw press Meta+V >/dev/null 2>&1 || fail_paste "paste key failed (is session $session open and the field focused?)"
clear_clip

# Read back NAMES only: the eval returns the names found in the focused field, never the values.
got=$(pw --raw eval "(()=>{/*read-back*/return (document.activeElement.value||'').split('\\n').map(l=>l.split('=')[0].trim()).filter(Boolean).join(' ')})()" 2>/dev/null | tr -d '"')
missing=""
for n in $found; do case " $got " in *" $n "*) ;; *) missing="$missing $n" ;; esac; done
if [ -n "$missing" ]; then
  fail_paste "read-back: names missing from the field:$missing. Do not take a snapshot; ask the person to check the field."
fi
echo "pasted $count variables, read back by name: $found"
