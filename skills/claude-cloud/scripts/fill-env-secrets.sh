#!/bin/bash
# fill-env-secrets.sh --env-file FILE --names A,B,C [--session NAME] [--dry-run]
#
# NOT THE DEFAULT PATH. The default for loading a .env into a cloud environment is the clipboard route in
# references/environment-variables.md: the agent copies the lines, the person pastes. This script is for
# real secrets only, and only after the person was told the field is visible to everyone who can use the
# environment and said yes in this session.
# Preconditions it checks and names when one is missing: CLAUDE_CLOUD_PLAYWRIGHT_PROFILE (exit 6), a clipboard
# tool (exit 8), an open playwright-cli session (exit 9), the focused "Environment variables" field (exit 9).
#
# What it does: reads FILE (a local `.env`) inside this process, keeps only the listed NAMES that are set and
# non-empty, removes from the field the lines that already set those names, puts the new `NAME=value` lines on
# the clipboard through stdin, presses Meta+V in an already open playwright-cli session whose cursor is in
# that field, and clears the clipboard. Running it twice replaces by name. Values never appear in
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
# Replace by name: after the guard and BEFORE the clipboard, the page itself drops every line that sets one of
# the names to paste (`NAME=` or `export NAME=`). Other lines and comments stay. The change goes through the
# native value setter plus an `input` event, so the app registers it, and the cursor ends on a new last line.
# A second eval checks the app kept that value. The page returns a status word and a count, never field text.
# If the lines cannot be removed or checked (focus moved, read-only field, the app reverted the value, a quoted
# value that continues on the next line), the script exits 11 with the clipboard untouched.
#
# The read-back: each pasted name must be set exactly once in that field. Anything else is a failed paste.
#
# After a failed paste the script reads which element took it. If that element holds any of the names it
# selects all and deletes, then checks that the page no longer contains `NAME=` for any name (it prints only
# "clean" or "dirty" internally, never a value). Nothing is snapshotted or screenshotted.
#
# Exit codes:
#   0  pasted and read back (each name exactly once)
#   1  bad usage or nothing to paste
#   2  paste failed or read-back mismatch; the pasted text is gone from the page (or never landed). Old lines
#      removed before the paste stay removed, and cleanup may have emptied the field: close the dialog WITHOUT
#      saving and start again
#   6  no profile (CLAUDE_CLOUD_PLAYWRIGHT_PROFILE)
#   7  the person did not confirm (or no terminal)
#   8  no clipboard tool
#   9  focus guard: the focused element is not the "Environment variables" textarea in a dialog; nothing pasted,
#      clipboard untouched
#  10  paste failed AND the page could not be shown clean: the person must check the page and clear any field
#      that holds the pasted names before anything is sent. The clipboard is still cleared.
#  11  the old lines could not be removed or checked; nothing pasted, clipboard untouched. The field may be
#      half edited: close the dialog WITHOUT saving, open it again and retry, or edit those lines by hand
# The clipboard is cleared on every exit after the script touched it.
#
# Clipboard tool: pbcopy (macOS), clip.exe (WSL, Windows), wl-copy, xclip or xsel (Linux). CLAUDE_CLOUD_CLIP_CMD overrides it
# (a command that reads stdin). The paste key is Meta+V on macOS, Control+V elsewhere.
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
    *) echo "Usage: fill-env-secrets.sh --env-file FILE --names A,B,C [--session NAME] [--dry-run]. Exit: 0 pasted, 1 usage, 2 paste failed (page clean), 6 no profile, 7 not confirmed, 8 no clipboard tool, 9 focus is not the Environment variables textarea (nothing pasted), 10 paste failed and page not shown clean (person must check), 11 old lines not removed (nothing pasted)" >&2; exit 1 ;;
  esac
done
names=$(printf '%s' "$names" | tr ',' ' ' | tr -s '[:space:]' ' ' | sed -e 's/^ //' -e 's/ $//')
[ -f "$envfile" ] && [ -n "$names" ] || { echo "need --env-file (an existing file) and --names" >&2; exit 1; }
set -f
names=$(printf '%s\n' $names | awk '!seen[$0]++' | tr '\n' ' ' | sed 's/ $//') # a repeated name pastes once
set +f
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
if [ -z "${CLAUDE_CLOUD_CLIP_CMD:-}" ]; then
  if command -v pbcopy >/dev/null 2>&1; then CLAUDE_CLOUD_CLIP_CMD=pbcopy
  elif command -v clip.exe >/dev/null 2>&1; then CLAUDE_CLOUD_CLIP_CMD=clip.exe
  elif command -v wl-copy >/dev/null 2>&1; then CLAUDE_CLOUD_CLIP_CMD=wl-copy
  elif command -v xclip >/dev/null 2>&1; then CLAUDE_CLOUD_CLIP_CMD="xclip -selection clipboard"
  elif command -v xsel >/dev/null 2>&1; then CLAUDE_CLOUD_CLIP_CMD="xsel --clipboard --input"
  else CLAUDE_CLOUD_CLIP_CMD=pbcopy; fi
fi
clip=$CLAUDE_CLOUD_CLIP_CMD
mod=$(claude_cloud_mod_key)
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
desc=$(pw --raw eval "(()=>{/*focus-check*/const e=document.activeElement;if(!e)return 'none';window.__ccEnvField=e;let l=e.getAttribute('aria-label')||'';if(!l){l=(e.getAttribute('aria-labelledby')||'').split(' ').map(i=>(document.getElementById(i)||{}).textContent||'').join(' ')}if(!l.trim()&&e.labels&&e.labels[0]){l=e.labels[0].textContent||''}return [e.tagName,e.getAttribute('role')||'',e.closest('[role=dialog]')?'dialog':'nodialog',l.trim().replace(/\\s+/g,' ').replace(/[|\"]/g,'')].join('|')})()" 2>/dev/null | tr -d '"')
if [ -z "$desc" ]; then
  echo "precondition missing: no answer from the playwright-cli session '$session'. Open it first, headed, on the profile $CLAUDE_CLOUD_PROFILE_DIR (references/configure-environment.md, section 1), go to the environment's settings and click inside the Environment variables field, then run this again. Nothing was copied or pasted." >&2
  exit 9
fi
IFS='|' read -r f_tag f_role f_dlg f_label <<EOF_DESC
$desc
EOF_DESC
f_label_lc=$(printf '%s' "$f_label" | tr '[:upper:]' '[:lower:]')
want_lc=$(printf '%s' "${CLAUDE_CLOUD_ENV_FIELD_LABEL:-}" | tr '[:upper:]' '[:lower:]')
label_ok=0
case "$f_label_lc" in *"variables de entorno"*|*"environment variables"*) label_ok=1 ;; esac
[ -n "$want_lc" ] && case "$f_label_lc" in *"$want_lc"*) label_ok=1 ;; esac
if [ "$f_tag" != TEXTAREA ] || [ "$f_dlg" != dialog ] || [ "$label_ok" != 1 ]; then
  echo "precondition missing (focus guard): the focus is not in the field. The focused element is not the Environment variables textarea in a dialog (tag=${f_tag:-?} role=${f_role:-none} ${f_dlg:-?} label='${f_label:-}'). Nothing was copied or pasted. Click inside the field and run again; set CLAUDE_CLOUD_ENV_FIELD_LABEL if the label differs." >&2
  exit 9
fi

names_js="[$(for n in $found; do printf '"%s",' "$n"; done | sed 's/,$//')]"
# Page code shared by the evals: N = names to paste, nameOf(line) = the name that line sets, or "".
js_lib="const N=$names_js;"'const nameOf=l=>(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(l)||[])[1]||"";const e=document.activeElement;'

# Replace by name. Runs in the page, BEFORE the clipboard. Returns a status and a count, never field text.
strip_js='if(!e||e!==window.__ccEnvField||e.tagName!=="TEXTAREA"||!e.closest("[role=dialog]"))return "fail focus-moved";if(e.readOnly||e.disabled)return "fail read-only";const L=e.value.split("\n");const hit=l=>N.includes(nameOf(l));if(L.some(l=>{if(!hit(l))return false;const v=l.slice(l.indexOf("=")+1).trim();const q=v.charAt(0);return (q==="\x22"||q==="\x27")&&v.indexOf(q,1)<0}))return "fail multi-line-value";const K=L.filter(l=>!hit(l));let next=K.join("\n").replace(/\n+$/,"");if(next)next+="\n";if(next!==e.value){Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(e,next);e.dispatchEvent(new Event("input",{bubbles:true}))}e.setSelectionRange(next.length,next.length);window.__ccWant=next;return "ok "+(L.length-K.length)'
# A separate eval, so an app that re-renders the old value is caught. Leaves the cursor at the end.
check_js='const w=window.__ccWant;delete window.__ccWant;if(!e||e!==window.__ccEnvField)return "fail focus-moved";if(typeof w!=="string"||e.value!==w)return "fail value-reverted";e.setSelectionRange(w.length,w.length);return "ok"'

fail_strip() {
  echo "could not remove or check the old lines ($1). Nothing was copied or pasted. The field may be half edited: do NOT save the dialog. Close it without saving (confirm «Descartar» / Discard if asked), open it again and retry, or edit those lines by hand." >&2
  exit 11
}
stripped=$(pw --raw eval "(()=>{/*strip-names*/$js_lib$strip_js})()" 2>/dev/null | tr -d '"')
case "$stripped" in 'ok '[0-9]*) removed=${stripped#ok } ;; *) fail_strip "${stripped:-no answer from the page}" ;; esac
checked=$(pw --raw eval "(()=>{/*strip-check*/$js_lib$check_js})()" 2>/dev/null | tr -d '"')
[ "$checked" = ok ] || fail_strip "${checked:-no answer from the page}"
gone=""
[ "$removed" = 0 ] || gone="$removed old line(s) with these names were removed before the paste and are NOT back. Do NOT save the dialog: close it without saving (confirm «Descartar» / Discard if asked) to keep the saved values."

clear_clip() { printf '' | $clip >/dev/null 2>&1; }
trap clear_clip EXIT
printf '%s' "$payload" | $clip || { echo "clipboard write failed. $gone" >&2; exit 2; }
payload=""

# After a failed paste: find what took it, empty it if it holds a name, prove the page holds none.
recover_failed_paste() {
  local loc cleared verdict
  loc=$(pw --raw eval "(()=>{/*locate*/const N=$names_js;const e=document.activeElement;if(!e)return 'none|0';const t=(e.value!==undefined?e.value:e.textContent)||'';return e.tagName+'|'+(N.some(n=>t.includes(n+'='))?1:0)})()" 2>/dev/null | tr -d '"')
  case "$loc" in
    *'|1')
      echo "<${loc%%|*}> holds some of these names; emptying that element. If it is the field, its other lines go too: close the dialog without saving" >&2
      pw press "$mod+A" >/dev/null 2>&1 && pw press Backspace >/dev/null 2>&1 || cleared=fail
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
  [ -z "$gone" ] || echo "$gone" >&2
  recover_failed_paste || exit 10
  exit 2
}

pw press "$mod+V" >/dev/null 2>&1 || fail_paste "paste key failed (is session $session open and the field focused?)"
clear_clip

# Read back counts per NAME only: each pasted name must be set exactly once in the field.
read_js='if(!e||e!==window.__ccEnvField)return "focus-moved";const L=(e.value||"").split("\n");return N.map(n=>n+":"+L.filter(l=>nameOf(l)===n).length).join(" ")'
got=$(pw --raw eval "(()=>{/*read-back*/$js_lib$read_js})()" 2>/dev/null | tr -d '"')
missing=""; twice=""
for n in $found; do
  case " $got " in
    *" $n:1 "*) ;;
    *" $n:0 "*) missing="$missing $n" ;;
    *" $n:"*) twice="$twice $n" ;;
    *) missing="$missing $n" ;;
  esac
done
if [ -n "$missing$twice" ]; then
  fail_paste "read-back failed. names missing from the field:${missing:- none}; names set more than once:${twice:- none}. Do not take a snapshot; ask the person to check the field."
fi
echo "pasted $count variables (replaced $removed old lines), read back by name: $found"
