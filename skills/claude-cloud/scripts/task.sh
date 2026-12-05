#!/bin/bash
# task.sh [options] "<what the session must do>"
# task.sh [options] --prompt-file FILE
# task.sh --check
#
# Launches ONE task as a Claude Code cloud session, from the repository and branch you are on: no runbook,
# no fleet state, no launch worktree, and it never switches your branch. The branch must be pushed, because
# the session clones the remote.
#
# It reports which cloud environment the repo declares (remote.defaultEnvironmentId: the project's
# .claude/settings.local.json, then .claude/settings.json, then the user settings under
# ${CLAUDE_CONFIG_DIR:-~/.claude}), launches under a TTY, prints and records the session URL and says how
# to follow it. It does not choose the environment: the claude CLI does, from those same settings.
#
# Options:
#   --check             report the environment and the branch state, launch nothing
#   --dry-run           like --check, and print the prompt
#   --prompt-file FILE  read the task from FILE
#   --model NAME        model of the session
#   --push-branch NAME  branch the session pushes to. Default: your branch; on the default branch, a new
#                       cloud/<UTC time>
#   --allow-pr          let the session open one pull request. Default: it opens none
#   --wake              write to the session from the web UI afterwards (wake.sh), so it gets the claude.ai
#                       connectors. Only this needs CLAUDE_CLOUD_PLAYWRIGHT_PROFILE
#
# Variables:
#   CLAUDE_CLOUD_PERMISSION_MODE  default: auto
#   CLAUDE_CLOUD_HOME             where the record lives: <home>/tasks/tasks.txt and <home>/tasks/logs/.
#                                 Default: ~/.claude-cloud
#   CLAUDE_CLOUD_URL_WAIT_SEC     max wait for the URL. Default: 90
#   CLAUDE_CLOUD_WAKE_MESSAGE     message of --wake
#
# Exit codes: 0 launched (or checked), 1 usage or a missing tool, 3 not a repo or the branch is not pushed,
# 4 no URL (a session may exist: look at claude.ai/code before launching again), 6 --wake without a profile.
# A failed wake does not change the exit code; its own code is printed.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
source "$HERE/defaults.sh"
USAGE='Usage: task.sh [--model M] [--push-branch B] [--allow-pr] [--wake] [--dry-run] ("<task>" | --prompt-file F) | task.sh --check'
die() { echo "$2" >&2; exit "$1"; }

check=0; dry=0; allow_pr=0; wake=0; model=""; push=""; file=""; task=""
while [ $# -gt 0 ]; do
  case "$1" in
    --check) check=1; shift ;;
    --dry-run) dry=1; shift ;;
    --allow-pr) allow_pr=1; shift ;;
    --wake) wake=1; shift ;;
    --model) [ $# -ge 2 ] || die 1 "$USAGE"; model=$2; shift 2 ;;
    --push-branch) [ $# -ge 2 ] || die 1 "$USAGE"; push=$2; shift 2 ;;
    --prompt-file) [ $# -ge 2 ] || die 1 "$USAGE"; file=$2; shift 2 ;;
    -*) die 1 "$USAGE" ;;
    *) [ -z "$task" ] || die 1 "$USAGE"; task=$1; shift ;;
  esac
done
if [ -n "$file" ]; then
  [ -z "$task" ] && [ -f "$file" ] || die 1 "$USAGE"
  task=$(cat "$file")
fi
[ "$check" = 1 ] || [ -n "$task" ] || die 1 "$USAGE"
command -v python3 >/dev/null 2>&1 || die 1 "python3 is required"

root=$(git rev-parse --show-toplevel 2>/dev/null) || die 3 "not in a git repository"
cd "$root" || die 3 "cannot enter $root"

# Prints only remote.defaultEnvironmentId of one settings file; nothing else in the file is ever shown.
env_id_in() {
  [ -f "$1" ] || return 0
  python3 -I -c '
import json, sys
try:
    value = json.load(open(sys.argv[1])).get("remote", {}).get("defaultEnvironmentId", "")
except Exception:
    sys.stderr.write("warning: cannot read %s\n" % sys.argv[1])
    sys.exit(0)
print(value if isinstance(value, str) else "")' "$1"
}
user_settings=${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json
env_id=""; env_from=""
for f in "$root/.claude/settings.local.json" "$root/.claude/settings.json" "$user_settings"; do
  id=$(env_id_in "$f")
  [ -n "$id" ] || continue
  # a self-hosted id counts only in user or managed settings
  case "$id" in ccpool_*) [ "$f" = "$user_settings" ] || { echo "warning: self-hosted id in $f is ignored by the CLI" >&2; continue; } ;; esac
  env_id=$id; env_from=$f; break
done
if [ -n "$env_id" ]; then echo "environment: $env_id (from $env_from)"
else echo "environment: none declared; the CLI picks its fallback. Set remote.defaultEnvironmentId in .claude/settings.json, or run /remote-env"; fi

branch=$(git symbolic-ref -q --short HEAD) || die 3 "detached HEAD: switch to a branch first"
git remote get-url origin >/dev/null 2>&1 || die 3 "no origin remote: the session could not push anything back"
listing=$(git ls-remote origin "refs/heads/$branch") || die 3 "cannot reach origin"
remote_sha=$(printf '%s' "$listing" | awk 'NR == 1 { print $1 }')
[ -n "$remote_sha" ] || die 3 "branch $branch is not on origin. Push it first: git push -u origin $branch"
[ "$remote_sha" = "$(git rev-parse HEAD)" ] || die 3 "branch $branch differs from origin/$branch. Push or pull first"
echo "branch: $branch (pushed)"
[ -z "$(git status --porcelain)" ] || echo "warning: uncommitted changes in this checkout; do not count on the session seeing them" >&2
[ "$check" = 0 ] || exit 0

default=$(printf '%s' "$CLAUDE_CLOUD_RETURN_REF_DEFAULT" | sed 's#^origin/##')
on_default=0
case "$branch" in "$default"|main|master) on_default=1 ;; esac
if [ -z "$push" ]; then
  if [ "$on_default" = 1 ]; then push=cloud/$(date -u +%Y%m%d-%H%M%S); else push=$branch; fi
fi
git check-ref-format --branch "$push" >/dev/null 2>&1 || die 1 "bad --push-branch: $push"
if [ "$allow_pr" = 1 ]; then
  if [ "$push" != "$branch" ]; then base=$branch; else base=$default; fi
  pr="When the work is pushed, you may open one pull request from $push into $base. gh pr fails here (it uses GraphQL and the proxy rejects it): use the built-in GitHub tools or gh api repos/{owner}/{repo}/pulls."
else
  pr=$CLAUDE_CLOUD_NO_PR_SENTENCE
fi
prompt="$task

You start from branch $branch. Work on branch $push: switch to it if you start on another one, and create it from the current commit if it does not exist. $(claude_cloud_ident_sentence)$(claude_cloud_push_sentence) $pr Commit and push ONLY to branch $push, with no attribution to Claude and no Co-Authored-By. Do not wait for answers: if something blocks you, say what and why in your last message, commit what you have, push, and stop."
if [ "$dry" = 1 ]; then printf 'prompt:\n%s\n' "$prompt"; exit 0; fi

command -v claude >/dev/null 2>&1 || die 1 "claude is not on PATH"
# Fail before creating the session: a wake that cannot happen should not be discovered afterwards.
if [ "$wake" = 1 ]; then claude_cloud_require_profile || exit 6; fi
tasks=${CLAUDE_CLOUD_HOME:-$HOME/.claude-cloud}/tasks
mkdir -p "$tasks/logs" || die 1 "cannot create $tasks"
record=$tasks/tasks.txt
[ -s "$record" ] || echo "# branch url epoch from-branch environment repo · one line per task" >> "$record"
log=$(mktemp "$tasks/logs/$(date -u +%Y%m%d-%H%M%S).XXXXXX") || die 1 "cannot create a log"
claude_cloud_launch_tty "$log" --permission-mode "${CLAUDE_CLOUD_PERMISSION_MODE:-auto}" ${model:+--model "$model"} --cloud "$prompt"
url=$CLAUDE_CLOUD_URL
echo "$push ${url:-NO-URL} $(date +%s) $branch ${env_id:--} $root" >> "$record"
[ -n "$url" ] || die 4 "no URL yet, see $log. Check claude.ai/code before launching again"

id=${url##*/}
cat <<EOT
session: $url
recorded in $record

How to follow it (a cloud session has no Orca mailbox: no worker_done, no ask):
  branch   git fetch origin $push && git log --oneline origin/$push
  web      $url
  message  script -q /dev/null claude -p "<message>" --cloud $id   (one way: it sends, it shows no output; Linux, WSL: script -q -c 'claude -p "<message>" --cloud $id' /dev/null)
EOT

if [ "$wake" = 1 ]; then
  message=${CLAUDE_CLOUD_WAKE_MESSAGE:-'Message from the coordinator, written from the web UI so this session gets the claude.ai connectors. Continue your task. If you already pushed it, do nothing else.'}
  CLAUDE_CLOUD_STATE_DIR="$tasks" bash "$HERE/wake.sh" "$url" "$message"
  echo "wake=$? (0 sent, 2 not logged in, 3 Cloudflare, 4 no composer, 5 lock; log $tasks/wake.log)"
fi
exit 0
