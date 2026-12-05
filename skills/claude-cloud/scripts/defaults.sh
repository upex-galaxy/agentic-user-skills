# defaults.sh · shared setup for the claude-cloud scripts. Load it with `source`; do not run it.
#
# It does five things:
#   1. Maps the deprecated CF_* variables to their CLAUDE_CLOUD_* names (claude_cloud_compat_env).
#      After this file runs, scripts read only the new names.
#   2. Computes the defaults that depend on the repo you are in:
#        CLAUDE_CLOUD_REPO_ROOT_DEFAULT   main checkout of the current repo (also from inside a worktree)
#        CLAUDE_CLOUD_WORKTREE_DEFAULT    $HOME/.claude-cloud/worktrees/<repo-name>
#        CLAUDE_CLOUD_RETURN_REF_DEFAULT  the remote default branch (origin/HEAD), or origin/main
#        CLAUDE_CLOUD_STATE_DIR_DEFAULT   $HOME/.claude-cloud/state (only wake.sh falls back to it)
#   3. Checks the required Playwright profile (claude_cloud_require_profile).
#   4. Resolves the state file names, new or legacy (claude_cloud_state_files).
#   5. Holds what launch.sh and task.sh share: the git identity and push sentences of the prompt, and the
#      launch under a TTY.
# Everything can be overridden with a CLAUDE_CLOUD_* variable.

# 1 · Deprecated CF_* names. One line per old variable that is set; the new name wins when both are set.
# Each mapped value is exported, so child scripts see the new name and do not repeat the line.
# CF_DESPERTAR_PERFIL is not mapped on purpose: the profile has no fallback of any kind.
CLAUDE_CLOUD_RENAMES="
CF_ESTADO CLAUDE_CLOUD_STATE_DIR
CF_RUNBOOK CLAUDE_CLOUD_RUNBOOK
CF_WORKTREE CLAUDE_CLOUD_WORKTREE
CF_ROOT CLAUDE_CLOUD_REPO_ROOT
CF_REPO CLAUDE_CLOUD_REPO
CF_PREFIJO CLAUDE_CLOUD_BRANCH_PREFIX
CF_VOLVER CLAUDE_CLOUD_RETURN_REF
CF_TAREA CLAUDE_CLOUD_TASK
CF_EXTRA CLAUDE_CLOUD_EXTRA
CF_PROMPT CLAUDE_CLOUD_PROMPT_FILE
CF_MODO CLAUDE_CLOUD_PERMISSION_MODE
CF_DESPERTAR CLAUDE_CLOUD_WAKE
CF_DESPERTAR_MSG CLAUDE_CLOUD_WAKE_MESSAGE
CF_DESPERTAR_DESAFIO_SEG CLAUDE_CLOUD_WAKE_CHALLENGE_SEC
CF_DESPERTAR_COMPOSER_SEG CLAUDE_CLOUD_WAKE_COMPOSER_SEC
CF_DESPERTAR_CANDADO_SEG CLAUDE_CLOUD_WAKE_LOCK_SEC
CF_DESPERTAR_COMPOSER CLAUDE_CLOUD_WAKE_COMPOSER
CF_DESPERTAR_TECLA CLAUDE_CLOUD_WAKE_KEY
CF_MAX CLAUDE_CLOUD_MAX_SESSIONS
CF_TRABADA_MIN CLAUDE_CLOUD_STUCK_MIN
CF_GRACIA_MIN CLAUDE_CLOUD_GRACE_MIN
CF_ABANDONO_MIN CLAUDE_CLOUD_ABANDON_MIN
CF_PATRON CLAUDE_CLOUD_DELIVERY_PATTERN
CF_ESPERA CLAUDE_CLOUD_POLL_SEC
CF_VUELTAS CLAUDE_CLOUD_MAX_POLLS
CF_RELANZAR CLAUDE_CLOUD_RELAUNCH
CF_MENSAJE CLAUDE_CLOUD_STUCK_MESSAGE
CF_ESPERA_CONECTOR CLAUDE_CLOUD_CONNECTOR_WAIT_PATTERN
CF_PAUSA_LOGIN_MIN CLAUDE_CLOUD_LOGIN_PAUSE_MIN
"
claude_cloud_compat_env() {
  local old new
  while read -r old new; do
    [ -n "$old" ] || continue
    if [ -z "${!new+x}" ] && [ -n "${!old+x}" ]; then
      export "$new=${!old}"
      echo "deprecated: $old is now $new" >&2
    fi
  done <<< "$CLAUDE_CLOUD_RENAMES"
  if [ -n "${CF_DESPERTAR_PERFIL+x}" ] && [ -z "${CLAUDE_CLOUD_PROFILE_NOTICE_SHOWN:-}" ]; then
    export CLAUDE_CLOUD_PROFILE_NOTICE_SHOWN=1
    echo "deprecated: CF_DESPERTAR_PERFIL is ignored; set CLAUDE_CLOUD_PLAYWRIGHT_PROFILE instead" >&2
  fi
  return 0
}
claude_cloud_compat_env

# 2 · Defaults that depend on the current repo
CLAUDE_CLOUD_REPO_ROOT_DEFAULT=$(d=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null) && dirname "$d" || true)
CLAUDE_CLOUD_WORKTREE_DEFAULT=
if [ -n "$CLAUDE_CLOUD_REPO_ROOT_DEFAULT" ]; then
  CLAUDE_CLOUD_WORKTREE_DEFAULT=$HOME/.claude-cloud/worktrees/$(basename "$CLAUDE_CLOUD_REPO_ROOT_DEFAULT")
fi
CLAUDE_CLOUD_RETURN_REF_DEFAULT=$(git symbolic-ref -q --short refs/remotes/origin/HEAD 2>/dev/null || echo origin/main)
CLAUDE_CLOUD_STATE_DIR_DEFAULT=$HOME/.claude-cloud/state

# 3 · The Playwright profile logged into the claude.ai account that owns the cloud sessions.
# Required, no default. On success it sets CLAUDE_CLOUD_PROFILE_DIR (no trailing slash),
# CLAUDE_CLOUD_PW_SESSION (the profile's basename, used as the playwright-cli session name) and
# CLAUDE_CLOUD_PROFILE_LOCK (<profile>.lock next to the profile). On failure it prints why and returns 6.
claude_cloud_require_profile() {
  local p=${CLAUDE_CLOUD_PLAYWRIGHT_PROFILE:-}
  local where='the env block of the settings.json of the Claude profile you are using ($CLAUDE_CONFIG_DIR/settings.json, default ~/.claude/settings.json)'
  local target='a Playwright profile logged into the claude.ai account that owns your cloud sessions.'
  if [ -z "$p" ]; then
    echo "CLAUDE_CLOUD_PLAYWRIGHT_PROFILE is not set. Add it to $where, pointing at $target" >&2
    return 6
  fi
  while [ "${#p}" -gt 1 ] && [ "${p%/}" != "$p" ]; do p=${p%/}; done
  if [ ! -d "$p" ]; then
    echo "CLAUDE_CLOUD_PLAYWRIGHT_PROFILE points at $p, which does not exist. Fix it in $where, so it points at $target" >&2
    return 6
  fi
  CLAUDE_CLOUD_PROFILE_DIR=$p
  CLAUDE_CLOUD_PW_SESSION=$(basename "$p")
  CLAUDE_CLOUD_PROFILE_LOCK=$p.lock
  return 0
}

# 4 · State file names inside a state dir ($1). New names by default; a state dir that already holds the
# legacy sesiones.txt (and no sessions.txt) keeps all its legacy names, so a fleet started before the
# rename resumes without relaunching anything. Sets:
#   CC_SESSIONS   sessions.txt  (legacy sesiones.txt)     durable `unit url epoch` record, never deleted
#   CC_QUEUE_LOG  queue.log     (legacy cola.log)
#   CC_MESSAGES   messages.txt  (legacy mensajes.txt)     automatic CLI messages sent by queue.sh
#   CC_WAKES      wakes.txt     (legacy despertares.txt)  web wakes sent by queue.sh
#   CC_LAUNCHES   launches/     (legacy lanzamientos/)    launch logs, one per unit
#   CC_WAKE_LOG   wake.log      (legacy despertar.log)    wake.sh log
#   CC_WAKE_SHOTS wake/         (legacy despertar/)       wake.sh screenshots
claude_cloud_state_files() {
  local d=$1
  if [ -e "$d/sesiones.txt" ] && [ ! -e "$d/sessions.txt" ]; then
    CC_SESSIONS=$d/sesiones.txt; CC_QUEUE_LOG=$d/cola.log; CC_MESSAGES=$d/mensajes.txt
    CC_WAKES=$d/despertares.txt; CC_LAUNCHES=$d/lanzamientos
    CC_WAKE_LOG=$d/despertar.log; CC_WAKE_SHOTS=$d/despertar
  else
    CC_SESSIONS=$d/sessions.txt; CC_QUEUE_LOG=$d/queue.log; CC_MESSAGES=$d/messages.txt
    CC_WAKES=$d/wakes.txt; CC_LAUNCHES=$d/launches
    CC_WAKE_LOG=$d/wake.log; CC_WAKE_SHOTS=$d/wake
  fi
  return 0
}

# Patterns shared by queue.sh and watch.sh. Both marker names, both log file names and both log phrases
# count, so runbooks written before the rename keep working.
CLAUDE_CLOUD_DELIVERY_PATTERN_DEFAULT='(^|/)(delivery|entrega)\.json$'
CLAUDE_CLOUD_CONNECTOR_WAIT_PATTERN_DEFAULT='waiting for connector|esperando conector'
CLAUDE_CLOUD_LOG_FILE_PATTERN='(^|/)(cloud-log|nube-log)\.md$'

# 5 · Shared by launch.sh and task.sh.
# Measured 2026-11-25/12-01: a session started from the terminal has no origin, so its first push gets a 403, and auto mode
# denies add_repo unless the prompt authorizes it; without a git identity its commits are authored as the cloud default.
claude_cloud_ident_sentence() {
  git config user.name >/dev/null 2>&1 && git config user.email >/dev/null 2>&1 &&
    printf 'Before your first commit run: git config user.name "%s" && git config user.email "%s". ' "$(git config user.name)" "$(git config user.email)"
}
claude_cloud_push_sentence() {
  printf 'If push gives 403 or origin is missing, use add_repo for %s with push access, then push only your branch.' \
    "$(git remote get-url origin 2>/dev/null | sed -E 's#^.*github.com[:/]##; s#\.git$##')"
}
CLAUDE_CLOUD_NO_PR_SENTENCE='Do not open a pull request (gh pr uses GraphQL and the proxy rejects it).'

# claude_cloud_script <log> <command> [args...]
# Runs the command on a pseudo-terminal and leaves its output in <log>. `script` has two forms:
# BSD (macOS) takes the command after the file, util-linux (Linux, WSL) takes it as one string after -c.
claude_cloud_script() {
  local log=$1
  shift
  case "$(uname -s)" in
    Linux) script -q -c "$(printf '%q ' "$@")" "$log" ;;
    *) script -q "$log" "$@" ;;
  esac
}

# claude_cloud_mod_key
# The modifier Playwright presses for a "Command" shortcut: Meta on macOS, Control on Linux and Windows.
claude_cloud_mod_key() {
  case "$(uname -s)" in
    Darwin) echo Meta ;;
    *) echo Control ;;
  esac
}

# claude_cloud_sha256 <file>
# The SHA-256 of a file as hex: `shasum` (macOS, most Linux), else `sha256sum` (minimal Linux images).
claude_cloud_sha256() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk '{print $1}'
  else sha256sum "$1" | awk '{print $1}'; fi
}

# claude_cloud_launch_tty <log> <claude arguments...>
# `claude --cloud` needs a TTY: `claude_cloud_script` provides one and leaves the output in <log>.
# Waits up to CLAUDE_CLOUD_URL_WAIT_SEC (90) and sets CLAUDE_CLOUD_URL, empty when no URL appeared.
claude_cloud_launch_tty() {
  local log=$1 waited=0
  shift
  (claude_cloud_script "$log" claude "$@" </dev/null >/dev/null 2>&1 &)
  # "Created cloud session" is the Claude Code CLI's own output; do not translate it
  while [ "$waited" -lt "${CLAUDE_CLOUD_URL_WAIT_SEC:-90}" ]; do
    sleep 3; waited=$((waited + 3))
    grep -a -q "Created cloud session" "$log" 2>/dev/null && break
  done
  CLAUDE_CLOUD_URL=$(LC_ALL=C tr -d '\r' < "$log" 2>/dev/null | grep -a -o 'https://claude.ai/code/session_[A-Za-z0-9]*' | head -1)
}
