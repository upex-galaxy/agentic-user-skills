# Preset: pr-review. Sourced by wake-on.sh, never run directly.
PRESET_SUMMARY="One GitHub PR: reviews, inline comments, plain comments (and edits to them), PR state and review decision. Ignores the PR author (read from GitHub), any extra IGNORE logins and [bot] accounts. Ends itself when the PR is merged or closed."
PRESET_PARAMS="REPO=owner/name PR=<number> [IGNORE=<login[,login] to ignore besides the PR author>] [INTERVAL=120]"

preset_init() {
  [ -n "${REPO:-}" ] && [ -n "${PR:-}" ] || { echo "pr-review needs REPO=owner/name and PR=<number>" >&2; return 1; }
  local author
  author=$(gh pr view "$PR" --repo "$REPO" --json author -q .author.login) || return 1
  [ -n "$author" ] || { echo "pr-review could not read the author of $REPO#$PR" >&2; return 1; }
  IGNORE_LOGINS="$author${IGNORE:+,$IGNORE}"
  # Watches saved before IGNORE existed carry SELF=<login to ignore>, and a restart must keep ignoring it.
  # The engine's own SELF is a path, so a value without a slash can only be that saved login.
  case "${SELF:-}" in ''|*/*) ;; *) IGNORE_LOGINS="$IGNORE_LOGINS,$SELF" ;; esac
}

# Reads a GitHub list on stdin and prints $1 (a jq expression) for each item whose author is not a bot and
# not ignored. Logins are compared whole and without case: "ann" is not ignored because "ann-dev" is.
from_others() {
  jq -r --arg ignore "$IGNORE_LOGINS" '($ignore | ascii_downcase | gsub(" "; "") | split(",")) as $skip
    | .[] | (.user.login | ascii_downcase) as $who
    | select(($who | endswith("[bot]") | not) and all($skip[]; . != $who)) | '"$1"
}

# One line per fact. Comments carry updated_at so an edit shows up as a new line.
# pipefail (set by the engine) makes a failing `gh` fail the whole snapshot, so a half-read
# poll can never be mistaken for "the comments were deleted".
preset_snapshot() {
  local head reviews inline plain
  head=$(gh pr view "$PR" --repo "$REPO" --json state,reviewDecision \
    -q '"pr:state=" + .state + " decision=" + (if .reviewDecision == "" then "none" else .reviewDecision end)') || return 1
  reviews=$(gh api "repos/$REPO/pulls/$PR/reviews" --paginate \
    | from_others '"review:\(.id):\(.state):\(.user.login)"') || return 1
  inline=$(gh api "repos/$REPO/pulls/$PR/comments" --paginate \
    | from_others '"inline:\(.id):\(.user.login):\(.updated_at)"') || return 1
  plain=$(gh api "repos/$REPO/issues/$PR/comments" --paginate \
    | from_others '"plain:\(.id):\(.user.login):\(.updated_at)"') || return 1
  printf '%s\n%s\n%s\n%s\n' "$head" "$reviews" "$inline" "$plain"
}

# Reads the snapshot on stdin. Succeeds, printing the reason, when the PR can no longer change.
preset_terminal() {
  local state
  state=$(sed -n 's/^pr:state=\([A-Z]*\) .*/\1/p' | head -n 1)
  case "$state" in
    MERGED) echo "PR merged" ;;
    CLOSED) echo "PR closed without merging" ;;
    *) return 1 ;;
  esac
}

# Removed lines are ignored on purpose: a replaced state line shows up as an added one.
preset_describe() {
  local line kind rest id who body
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    kind="${line%%:*}"; rest="${line#*:}"; id="${rest%%:*}"; who="${rest#*:}"
    case "$kind" in
      pr)     emit "PR now: ${line#pr:}" ;;
      review) body=$(gh api "repos/$REPO/pulls/$PR/reviews/$id" --jq '.body' 2>/dev/null | oneline 600)
              emit "REVIEW ${who} | ${body:-<no text>}" ;;
      inline) body=$(gh api "repos/$REPO/pulls/comments/$id" --jq '"[\(.path):\(.line // "-")] " + .body' 2>/dev/null | oneline 600)
              emit "INLINE COMMENT ${who%%:*} | ${body:-<unreadable>}" ;;
      plain)  body=$(gh api "repos/$REPO/issues/comments/$id" --jq '.body' 2>/dev/null | oneline 600)
              emit "PR COMMENT ${who%%:*} | ${body:-<unreadable>}" ;;
    esac
  done <<< "${WAKE_ADDED:-}"
}
