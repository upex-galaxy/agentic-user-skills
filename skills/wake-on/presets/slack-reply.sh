# Preset: slack-reply. Sourced by wake-on.sh, never run directly.
# Polls one Slack conversation (or one thread) through scripts/slack-wait.ts with a Slack USER token, and
# reports each message one person writes after the watch started. Setup: references/slack-wait.md.
PRESET_SUMMARY="One Slack conversation or thread: every message (and edit) one person writes after the watch started. Needs a Slack user token, see references/slack-wait.md."
PRESET_PARAMS="CHANNEL=<C/G/D id> FROM=<U id of the person> [THREAD=<parent ts>] [OLDEST=<ts>, default: now] [INTERVAL=60, min 30]"

SLACK_WAIT="$SKILL_DIR/scripts/slack-wait.ts"

preset_init() {
  # FROM, not USER: a USER parameter would overwrite the login name every child process reads.
  [ -n "${CHANNEL:-}" ] && [ -n "${FROM:-}" ] || { echo "slack-reply needs CHANNEL=<conversation id> and FROM=<Slack user id>" >&2; return 1; }
  command -v bun >/dev/null || { echo "slack-reply needs bun on PATH (https://bun.sh)" >&2; return 1; }
  INTERVAL="${INTERVAL:-60}"
  [ "$INTERVAL" -ge 30 ] 2>/dev/null || { echo "slack-reply: INTERVAL must be 30 seconds or more" >&2; return 1; }
  # Fails fast (exit 3, the reason on stderr, which `start` shows) when there is no token or Slack refuses it.
  bun "$SLACK_WAIT" --check >/dev/null || return 1
  # The start point is saved with the watch, so a restart reports what was written while the watcher was down.
  if [ -z "${OLDEST:-}" ]; then
    OLDEST="$(date +%s).000000"
    printf 'OLDEST=%q\n' "$OLDEST" >> "$META"
  fi
}

preset_snapshot() {
  local args=(--snapshot --channel "$CHANNEL" --user "$FROM" --oldest "$OLDEST")
  [ -n "${THREAD:-}" ] && args+=(--thread "$THREAD")
  bun "$SLACK_WAIT" "${args[@]}"
}

# A line is `ts<TAB>user<TAB>text`. A ts present on both sides is an edit; a ts only on the removed side
# fell out of the API page and is not reported.
preset_describe() {
  local line ts rest
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    ts="${line%%	*}"; rest="${line#*	}"
    if printf '%s\n' "${WAKE_REMOVED:-}" | grep -q "^$ts	"; then
      emit "SLACK EDITED ts=$ts $(printf '%s' "$rest" | tr '\t' ' ' | oneline)"
    else
      emit "SLACK REPLY ts=$ts $(printf '%s' "$rest" | tr '\t' ' ' | oneline)"
    fi
  done <<< "${WAKE_ADDED:-}"
}
