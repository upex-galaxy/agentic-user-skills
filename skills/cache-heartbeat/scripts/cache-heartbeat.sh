#!/bin/bash
# cache-heartbeat: keep the prompt cache of an idle Claude Code session warm with a cheap ping.
#
# Hook entry points (stdin: the hook's JSON input):
#   cache-heartbeat.sh stop     Stop hook, run with asyncRewake. Sleeps, then exits 2 to wake the session.
#   cache-heartbeat.sh prompt   UserPromptSubmit hook. Cancels the pending ping and resets the counter.
#   cache-heartbeat.sh end      SessionEnd hook. Cancels the pending ping.
# Commands for people:
#   cache-heartbeat.sh allow <session-id|dir:/abs/path>   add to the allowlist
#   cache-heartbeat.sh deny  <session-id|dir:/abs/path>   remove from the allowlist
#   cache-heartbeat.sh list                               show the allowlist and the settings in effect
#   cache-heartbeat.sh off | on                           global kill switch
#   cache-heartbeat.sh report [session-id]                pings and their cost, from the logs
#   cache-heartbeat.sh install <settings.json> [--apply]  print (or apply) the hooks for one settings file
#   cache-heartbeat.sh uninstall <settings.json> [--apply]
#
# State lives under $CACHE_HEARTBEAT_HOME, by default <CLAUDE_CONFIG_DIR or ~/.claude>/cache-heartbeat, so each
# Claude profile (for example ~/.claude-curacity) keeps its own allowlist and logs.
set -u

SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
PROFILE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
HOME_DIR="${CACHE_HEARTBEAT_HOME:-$PROFILE_DIR/cache-heartbeat}"
LEGACY_DIR="$PROFILE_DIR/latido"   # the skill's first name; its state is copied over once
CONFIG="$HOME_DIR/config"

# First run under the new name: copy the old state (allowlist, switch, config, session logs and
# counters) so the pilot carries on. Copy into a temp folder and rename it, so two hooks starting at
# once cannot half-migrate. The old folder stays: a ping already pending under the old name still
# writes there, and the person can delete it.
migrate_legacy() {
  [ -z "${CACHE_HEARTBEAT_HOME:-}" ] && [ ! -e "$HOME_DIR" ] && [ -d "$LEGACY_DIR" ] || return 0
  local tmp="$HOME_DIR.migrating.$$" f
  cp -R "$LEGACY_DIR" "$tmp" 2>/dev/null || { rm -rf "$tmp"; return 0; }
  for f in "$tmp"/sessions/*/latido.log; do
    [ -f "$f" ] && mv "$f" "$(dirname "$f")/cache-heartbeat.log"
  done
  mv "$tmp" "$HOME_DIR" 2>/dev/null || rm -rf "$tmp"
}
migrate_legacy
[ -f "$CONFIG" ] && . "$CONFIG"

INTERVAL="${CACHE_HEARTBEAT_INTERVAL:-3000}"        # seconds after Stop; must stay under the 1h TTL
MAX="${CACHE_HEARTBEAT_MAX:-8}"                     # pings in a row without a real prompt
MAX_TOKENS="${CACHE_HEARTBEAT_MAX_TOKENS:-700000}"  # above this the session needs a handoff, not a ping
SETTLE="${CACHE_HEARTBEAT_SETTLE:-4}"               # seconds to let the transcript catch up before reading it
MESSAGE="${CACHE_HEARTBEAT_MESSAGE:-Cache heartbeat: reply only 'ok', no thinking, no tools.}"
LEGACY_MESSAGE="Latido: respondé solo 'ok'"   # pings sent under the old name still count as pings
MENU_RE="${CACHE_HEARTBEAT_MENU_RE:-Esc to cancel|Enter to (select|confirm)|to navigate|Do you want to}"
MENU_RETRIES="${CACHE_HEARTBEAT_MENU_RETRIES:-3}"  # re-checks, one minute apart, while a menu is open
HOOK_TIMEOUT=3600
# The hook is killed at its timeout, and the cache dies an hour after the last request started.
if [ $((INTERVAL + MENU_RETRIES * 60 + SETTLE)) -gt 3400 ]; then INTERVAL=$((3400 - MENU_RETRIES * 60 - SETTLE)); fi

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
epoch() { date +%s; }
mtime() { stat -f %m "$1" 2>/dev/null || stat -c %Y "$1" 2>/dev/null || echo 0; }

sdir() { printf '%s/sessions/%s' "$HOME_DIR" "$1"; }
log() { # session event details...
  local d; d="$(sdir "$1")"; mkdir -p "$d"
  printf '%s\t%s\t%s\n' "$(now)" "$2" "${3:-}" >>"$d/cache-heartbeat.log"
}

# Last API usage in the transcript: "<context> <cache_read> <cache_write> <input> <output>".
last_usage() {
  [ -f "${1:-}" ] || { echo "0 0 0 0 0"; return; }
  tail -n 400 "$1" | jq -rs '
    [ .[] | select(.type == "assistant" and .message.usage != null) | .message.usage ] | last
    | if . == null then "0 0 0 0 0" else
      [ ((.input_tokens // 0) + (.cache_read_input_tokens // 0) + (.cache_creation_input_tokens // 0)),
        (.cache_read_input_tokens // 0), (.cache_creation_input_tokens // 0),
        (.input_tokens // 0), (.output_tokens // 0) ] | map(tostring) | join(" ") end' 2>/dev/null \
    || echo "0 0 0 0 0"
}

# Why this session must never ping, or nothing. Checked before scheduling.
excluded() { # session cwd
  [ -f "$HOME_DIR/off" ] && { echo "global off"; return; }
  [ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && { echo "cloud session"; return; }
  [ "${ORCA_STRUCTURED_SESSION:-}" = "1" ] && { echo "orca worker or bot chat"; return; }
  case "${ORCA_TERMINAL_HANDLE:-}" in structworker_* | bot*) echo "orca worker or bot chat"; return ;; esac
  case "$2" in "$HOME"/.orca/bots/*) echo "orca bot home"; return ;; esac
  allowed "$1" "$2" || echo "not in allowlist"
}

allowed() { # session cwd
  local f="$HOME_DIR/allowlist" line
  [ -f "$f" ] || return 1
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%%#*}"; line="${line//[[:space:]]/}"
    [ -z "$line" ] && continue
    [ "$line" = "$1" ] && return 0
    case "$line" in dir:*) case "$2/" in "${line#dir:}"/*) return 0 ;; esac ;; esac
  done <"$f"
  return 1
}

kill_pending() { # session
  local d pid; d="$(sdir "$1")"
  [ -f "$d/pid" ] || return 0
  pid="$(cat "$d/pid" 2>/dev/null)"
  rm -f "$d/pid" "$d/token"   # first, so the victim can tell this kill from someone else's
  if [ -n "$pid" ] && [ "$pid" != "$$" ]; then
    pkill -P "$pid" 2>/dev/null; kill "$pid" 2>/dev/null
  fi
}

# A menu, a permission dialog or text half typed: Orca can show the terminal, the hook cannot.
terminal_busy() {
  case "${ORCA_TERMINAL_HANDLE:-}" in term_*) ;; *) return 1 ;; esac
  local orca="${ORCA_CLI_COMMAND:-orca}" tail
  tail="$("$orca" terminal read --terminal "$ORCA_TERMINAL_HANDLE" --screen --json 2>/dev/null \
    | jq -r '.result.terminal.tail // [] | .[]' 2>/dev/null | grep -v '^[[:space:]]*$' | tail -n 8)"
  [ -n "$tail" ] && printf '%s' "$tail" | grep -Eq "$MENU_RE"
}

hook_stop() {
  local input sid cwd tp d why token count usage ctx
  input="$(cat)"
  sid="$(jq -r '.session_id // empty' <<<"$input")"
  cwd="$(jq -r '.cwd // empty' <<<"$input")"
  tp="$(jq -r '.transcript_path // empty' <<<"$input")"
  [ -n "$sid" ] || exit 0
  why="$(excluded "$sid" "$cwd")"
  [ -n "$why" ] && exit 0   # silent: most sessions are not in the pilot
  d="$(sdir "$sid")"; mkdir -p "$d"
  kill_pending "$sid"
  echo $$ >"$d/pid"
  token="$(epoch).$$"; echo "$token" >"$d/token"
  # A pending ping that vanished without a trace is the pilot's open question: log who killed it.
  # (Our own cancels remove the pid file before they kill, so only foreign kills are logged.)
  trap '[ -f "$d/pid" ] && log "$sid" killed "TERM, pending ping dropped (pid $$)"; exit 143' TERM
  trap '[ -f "$d/pid" ] && log "$sid" killed "HUP, pending ping dropped (pid $$)"; exit 129' HUP

  # Record what the turn that just ended cost. After a ping, that turn was the ping itself.
  sleep "$SETTLE"
  usage="$(last_usage "$tp")"; ctx="${usage%% *}"
  if [ -f "$d/fired" ]; then
    rm -f "$d/fired"; log "$sid" pong "$(set -- $usage; echo "ctx=$1 cache_read=$2 cache_write=$3 input=$4 output=$5")"
  else
    log "$sid" turn "$(set -- $usage; echo "ctx=$1 cache_read=$2 cache_write=$3 input=$4 output=$5")"
  fi
  count="$(cat "$d/count" 2>/dev/null || echo 0)"
  if [ "$count" -ge "$MAX" ]; then
    log "$sid" cap "pings=$count; idle compaction takes over"; rm -f "$d/pid" "$d/token"; exit 0
  fi
  if [ "$ctx" -gt "$MAX_TOKENS" ]; then
    log "$sid" skip "context $ctx > $MAX_TOKENS, needs a handoff"; rm -f "$d/pid" "$d/token"; exit 0
  fi
  log "$sid" scheduled "in ${INTERVAL}s (ping $((count + 1)) of $MAX, pid $$)"

  sleep "$INTERVAL" & wait $!

  # Wake-up: ping only if nothing happened since this Stop.
  [ "$(cat "$d/token" 2>/dev/null)" = "$token" ] || exit 0
  rm -f "$d/pid" "$d/token"; trap - TERM HUP
  [ -f "$HOME_DIR/off" ] && { log "$sid" skip "global off"; exit 0; }
  allowed "$sid" "$cwd" || { log "$sid" skip "left the allowlist"; exit 0; }
  if [ -n "$tp" ] && [ "$(mtime "$tp")" -gt "$(( ${token%%.*} + SETTLE + 5 ))" ]; then
    log "$sid" skip "transcript moved since Stop: a turn is running"; exit 0
  fi
  # A menu means someone is there; give them a few minutes before giving up on this ping.
  local tries=0
  while terminal_busy; do
    tries=$((tries + 1))
    if [ "$tries" -gt "$MENU_RETRIES" ]; then log "$sid" skip "terminal shows a menu or dialog"; exit 0; fi
    echo $$ >"$d/pid"; echo "$token" >"$d/token"
    sleep 60 & wait $!
    [ "$(cat "$d/token" 2>/dev/null)" = "$token" ] || exit 0
    rm -f "$d/pid" "$d/token"
  done
  count=$((count + 1)); echo "$count" >"$d/count"; touch "$d/fired"
  log "$sid" fired "ping $count of $MAX, ctx=$ctx"
  printf '%s\n' "$MESSAGE" >&2
  exit 2
}

hook_prompt() {
  local input sid d; input="$(cat)"
  sid="$(jq -r '.session_id // empty' <<<"$input")"
  [ -n "$sid" ] || exit 0
  # The ping itself comes back through UserPromptSubmit as "Stop hook feedback": not a real prompt.
  jq -e --arg m "$MESSAGE" --arg l "$LEGACY_MESSAGE" '(.prompt // "") | contains($m) or contains($l)' <<<"$input" >/dev/null 2>&1 && exit 0
  d="$(sdir "$sid")"; [ -d "$d" ] || exit 0
  [ -f "$d/pid" ] && log "$sid" cancelled "real prompt"
  kill_pending "$sid"; rm -f "$d/count" "$d/fired"
  exit 0
}

hook_end() {
  local sid; sid="$(jq -r '.session_id // empty')"
  [ -n "$sid" ] && [ -d "$(sdir "$sid")" ] && { kill_pending "$sid"; log "$sid" end "session ended"; }
  exit 0
}

list_cmd() {
  echo "home: $HOME_DIR"
  echo "interval=${INTERVAL}s max=$MAX max_tokens=$MAX_TOKENS $([ -f "$HOME_DIR/off" ] && echo '(OFF)')"
  echo "allowlist:"; sed 's/^/  /' "$HOME_DIR/allowlist" 2>/dev/null || echo "  (empty)"
}

edit_allow() { # add|del entry
  mkdir -p "$HOME_DIR"; local f="$HOME_DIR/allowlist"; touch "$f"
  [ -n "${2:-}" ] || { echo "usage: cache-heartbeat.sh allow|deny <session-id|dir:/abs/path>" >&2; exit 64; }
  if [ "$1" = add ]; then grep -qxF "$2" "$f" || echo "$2" >>"$f"
  else grep -vxF "$2" "$f" >"$f.tmp"; mv "$f.tmp" "$f"; fi
  list_cmd
}

report_cmd() {
  local dirs=() d sid
  if [ -n "${1:-}" ]; then dirs=("$(sdir "$1")"); else dirs=("$HOME_DIR"/sessions/*); fi
  for d in "${dirs[@]}"; do
    [ -f "$d/cache-heartbeat.log" ] || continue
    sid="$(basename "$d")"
    awk -F'\t' -v sid="$sid" '
      function v(k,  m) { return match($3, k "=[0-9]+") ? substr($3, RSTART + length(k) + 1, RLENGTH - length(k) - 1) + 0 : 0 }
      $2 == "fired" { fired++ }
      $2 == "pong" { pongs++; pr += v("cache_read"); pw += v("cache_write"); po += v("output") }
      $2 == "turn" { if (v("cache_write") > big) big = v("cache_write"); if (v("ctx") > ctx) ctx = v("ctx") }
      $2 == "cap" { caps++ }
      $2 == "skip" { skips++ }
      $2 == "killed" { killed++ }
      END {
        printf "%s  pings=%d pongs=%d caps=%d skips=%d killed=%d\n", sid, fired, pongs, caps, skips, killed
        printf "  pong tokens: cache_read=%d cache_write=%d output=%d\n", pr, pw, po
        # Token-equivalents at list multipliers: read 0.1x, 1h write 2x, output not counted.
        if (ctx > 0) printf "  one rewrite of the largest context (%d) at 2x = %d tok-eq; pings at 0.1x read + 2x write = %d tok-eq\n", ctx, ctx * 2, pr * 0.1 + pw * 2
      }' "$d/cache-heartbeat.log"
  done
}

HOOKS_JSON() { # script path
  jq -n --arg c "$1" --argjson t "$HOOK_TIMEOUT" '{
    Stop: [{hooks: [{type: "command", command: ($c + " stop"), asyncRewake: true, timeout: $t}]}],
    UserPromptSubmit: [{hooks: [{type: "command", command: ($c + " prompt"), timeout: 10}]}],
    SessionEnd: [{hooks: [{type: "command", command: ($c + " end"), timeout: 5}]}]
  }'
}

install_cmd() { # install|uninstall file [--apply]
  local mode="$1" file="${2:-}" apply="${3:-}" new
  [ -n "$file" ] || { echo "usage: cache-heartbeat.sh $mode <settings.json> [--apply]" >&2; exit 64; }
  [ -f "$file" ] || echo '{}' >"${file}.cache-heartbeat-new"
  local src="$file"; [ -f "$file" ] || src="${file}.cache-heartbeat-new"
  # Drop any earlier entry first (this name and the old `latido.sh` one), so install is idempotent,
  # uninstall is exact, and one write swaps old hooks for new with no gap and no duplicates.
  new="$(jq --arg c "cache-heartbeat.sh" --arg o "/latido.sh" '
    .hooks |= ((. // {})
      | with_entries(.value |= (map(.hooks |= map(select((.command // "") | (contains($c) or contains($o)) | not)))
                                | map(select(.hooks | length > 0))))
      | with_entries(select(.value | length > 0)))' "$src")" || { echo "cache-heartbeat: could not read $src" >&2; exit 1; }
  if [ "$mode" = install ]; then
    new="$(jq --argjson h "$(HOOKS_JSON "$SELF")" '.hooks |= (. // {}) | reduce ($h | keys[]) as $k (.; .hooks[$k] = ((.hooks[$k] // []) + $h[$k]))' <<<"$new")"
  fi
  rm -f "${file}.cache-heartbeat-new"
  jq -e 'type == "object"' >/dev/null 2>&1 <<<"$new" || { echo "cache-heartbeat: refusing to write $file (bad JSON)" >&2; exit 1; }
  if [ "$apply" != "--apply" ]; then
    echo "# dry run: hooks section of $file after $mode (add --apply to write it)"; jq '.hooks' <<<"$new"; return
  fi
  [ -f "$file" ] && cp "$file" "$file.cache-heartbeat-backup-$(date +%Y%m%d%H%M%S)"
  printf '%s\n' "$new" >"$file.tmp" && mv "$file.tmp" "$file"
  echo "$mode applied to $file (backup next to it)"
}

case "${1:-}" in
  stop) hook_stop ;;
  prompt) hook_prompt ;;
  end) hook_end ;;
  allow) edit_allow add "${2:-}" ;;
  deny) edit_allow del "${2:-}" ;;
  list) list_cmd ;;
  off) mkdir -p "$HOME_DIR"; touch "$HOME_DIR/off"; echo "cache-heartbeat off ($HOME_DIR)" ;;
  on) rm -f "$HOME_DIR/off"; echo "cache-heartbeat on ($HOME_DIR)" ;;
  report) report_cmd "${2:-}" ;;
  install | uninstall) install_cmd "$1" "${2:-}" "${3:-}" ;;
  *) sed -n '2,20p' "$SELF" | sed 's/^# \{0,1\}//'; exit 64 ;;
esac
