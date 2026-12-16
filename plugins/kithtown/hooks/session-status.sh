#!/bin/bash
# SessionStart: tell the agent where things stand. Prints the branch, how far
# it is ahead of and behind the branch it merges into, its open PR, and the
# latest result of the repo's nightly workflow when it has one.
#
#   * NEVER fails the session and never prints an error: offline, no gh, a 403
#     or a slow API each print a one-line "unavailable" and the hook exits 0.
#   * Fast: the fetches and API calls run in parallel under one deadline
#     (KITHTOWN_STATUS_DEADLINE seconds, default 3).
#   * Writes nothing tracked: only remote-tracking refs, from `git fetch` with
#     an explicit refspec (a single-branch clone's own refspec covers no base).
#   * GitHub through `gh api` REST: a cloud session's proxy refuses GraphQL.
#
# In a folder of checkouts (a multi-repo cloud session) it reports each one,
# in parallel, under the same deadline.
#
# The base is the first of: $KITHTOWN_BASE; the open PR's base; the upstream
# when it is another branch on origin; main.
# The nightly is the workflow file $KITHTOWN_NIGHTLY names, else
# .github/workflows/e2e-nightly.yml when the repo has it.

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
# Before kithtown_off: in a folder of checkouts, .claude/hooks/ is the user's
# own config, not a repo's hook; each child checks its own.
kithtown_fan_out "${BASH_SOURCE[0]}" parallel && exit 0
kithtown_off session-status && exit 0

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}" || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0

DEADLINE="${KITHTOWN_STATUS_DEADLINE:-3}"
note() { echo "[status]${KITHTOWN_IN:+ $KITHTOWN_IN:} $*"; }

BRANCH="$(git symbolic-ref --quiet --short HEAD 2>/dev/null)"
note "branch: ${BRANCH:-detached at $(git rev-parse --short HEAD 2>/dev/null || echo '?')}"

# owner/repo from the origin URL: https, ssh and the cloud git proxy all end in it.
REPO="$(git remote get-url origin 2>/dev/null | sed -E 's#\.git$##; s#^.*[/:]([^/:]+/[^/]+)$#\1#')"
[ -n "$REPO" ] || {
  note "no origin remote; nothing to compare against."
  exit 0
}

NIGHTLY="${KITHTOWN_NIGHTLY:-}"
[ -n "$NIGHTLY" ] || { [ -f .github/workflows/e2e-nightly.yml ] && NIGHTLY=e2e-nightly.yml; }

TMP="$(mktemp -d 2>/dev/null)" || exit 0
trap 'rm -rf "$TMP"' EXIT

# Run "$@" into $TMP/<name>, never prompting, killed at the deadline. The
# watchdog's output goes to /dev/null so its orphaned sleep cannot hold the
# hook's stdout open.
fetch() {
  local name="$1"
  shift
  GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh} -o BatchMode=yes" "$@" </dev/null >"$TMP/$name" 2>/dev/null &
  local pid=$!
  (sleep "$DEADLINE" && kill "$pid") >/dev/null 2>&1 &
  local dog=$!
  wait "$pid" && touch "$TMP/$name.ok"
  kill "$dog" 2>/dev/null
}

HAVE_GH=""
command -v gh >/dev/null 2>&1 && HAVE_GH=1

fetch main git fetch --quiet --no-tags origin "+refs/heads/main:refs/remotes/origin/main" &
if [ -n "$HAVE_GH" ] && [ -n "$BRANCH" ]; then
  fetch pr gh api "repos/$REPO/pulls?state=open&head=${REPO%%/*}:$BRANCH" \
    --jq '.[0] // empty | "#\(.number) \(.title)\(if .draft then " (draft)" else "" end) → \(.base.ref) \(.html_url)", .base.ref' &
fi
if [ -n "$HAVE_GH" ] && [ -n "$NIGHTLY" ]; then
  fetch nightly gh api "repos/$REPO/actions/workflows/$NIGHTLY/runs?branch=main&per_page=1" \
    --jq '.workflow_runs[0] // empty | "\(.conclusion // .status) \(.created_at[:10]) \(.html_url)"' &
fi
wait

BASE=main
WHY="default"
UPSTREAM="$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null)"
PR_BASE=""
[ -e "$TMP/pr.ok" ] && PR_BASE="$(sed -n 2p "$TMP/pr")"
if [ -n "${KITHTOWN_BASE:-}" ]; then
  BASE="${KITHTOWN_BASE#origin/}"
  WHY="from \$KITHTOWN_BASE"
elif [ -n "$PR_BASE" ]; then
  BASE="$PR_BASE"
  WHY="the PR's base"
elif [ -n "$UPSTREAM" ] && [ "$UPSTREAM" != "origin/$BRANCH" ] && [ "${UPSTREAM#origin/}" != "$UPSTREAM" ]; then
  BASE="${UPSTREAM#origin/}"
  WHY="the upstream"
fi

BASE_OK="$TMP/main.ok"
if [ "$BASE" != main ]; then
  fetch base git fetch --quiet --no-tags origin "+refs/heads/$BASE:refs/remotes/origin/$BASE"
  BASE_OK="$TMP/base.ok"
fi

if COUNTS="$(git rev-list --left-right --count "origin/$BASE...HEAD" 2>/dev/null)"; then
  read -r BEHIND AHEAD <<<"$COUNTS"
  FRESH="just fetched"
  [ -e "$BASE_OK" ] || FRESH="fetch failed; as of the last fetch"
  [ "$(git rev-parse --is-shallow-repository 2>/dev/null)" = true ] && FRESH="$FRESH; shallow clone"
  note "vs origin/$BASE (${WHY}; ${FRESH}): ${AHEAD} ahead, ${BEHIND} behind"
else
  note "vs origin/$BASE (${WHY}): unavailable (origin/$BASE could not be fetched)"
fi

if [ -z "$HAVE_GH" ]; then
  note "open PR: unavailable (no gh)"
  [ -n "$NIGHTLY" ] && note "nightly: unavailable (no gh)"
  exit 0
fi

if [ -z "$BRANCH" ]; then
  note "open PR: none (detached HEAD)"
elif [ ! -e "$TMP/pr.ok" ]; then
  note "open PR: unavailable (gh api failed or timed out)"
else
  note "open PR: $(head -1 "$TMP/pr" | grep . || echo none for this branch)"
fi

if [ -n "$NIGHTLY" ]; then
  if [ ! -e "$TMP/nightly.ok" ]; then
    note "nightly ($NIGHTLY): unavailable (gh api failed or timed out)"
  else
    note "nightly ($NIGHTLY): $(head -1 "$TMP/nightly" | grep . || echo no runs yet)"
  fi
fi

exit 0
