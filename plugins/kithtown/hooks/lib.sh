#!/bin/bash
# Sourced by the plugin's hooks, never run on its own.
#
# kithtown_off <name>: true when this hook should stand aside, because
#   * the repo ships its own hook of the same name in .claude/hooks/ (the
#     repo's own always wins, so a repo can adopt the plugin before it retires
#     its copies), or
#   * KITHTOWN_HOOKS_OFF (a settings.json `env` value, space or comma separated)
#     names it, or says `all`.
kithtown_off() {
  local name="$1" dir="${CLAUDE_PROJECT_DIR:-}"
  if [ -n "$dir" ] && [ -e "$dir/.claude/hooks/$name.sh" ]; then
    return 0
  fi
  # SRDTOWN_HOOKS_OFF is the name from before the Kith.town rename; still honoured.
  local off="${KITHTOWN_HOOKS_OFF:-${SRDTOWN_HOOKS_OFF:-}}"
  case " ${off//,/ } " in
    *" $name "* | *" all "*) return 0 ;;
  esac
  return 1
}

# kithtown_fan_out <script> <parallel|serial>: in a multi-repo cloud session
# (CLAUDE_CODE_REMOTE=true, or KITHTOWN_FAN_OUT=1 to opt in elsewhere) the
# project directory is a folder of checkouts (/home/user), not a repo. Then
# run <script> once per child checkout that has a package.json, with
# CLAUDE_PROJECT_DIR set to it, KITHTOWN_IN to its name and KITHTOWN_HOOKS_OFF
# widened by the child's own settings `env`. A child with its own
# .claude/hooks/<same name> is left alone with a note: the plugin stands aside
# for a repo's own hook, and Claude Code, having loaded only the parent's
# settings, will not run it either. `serial` runs the children one after
# another, printing as it goes (installs: no contention); `parallel` runs them
# together and prints in folder order (status: one deadline for all). Returns 1 when the project is inside a
# checkout, outside a cloud session, or there is none: the caller carries on.
#
# KITHTOWN_PATHS names a file each child appends `<bun version>
# <dir|system|none> <name>` to (and `$KITHTOWN_PATHS.op` the 1Password CLI's
# dir), so the caller decides once what later shells get.
kithtown_fan_out() {
  local script="$1" mode="$2" dir="${CLAUDE_PROJECT_DIR:-}" child tmp off base nightly left i=0
  local -a limit
  [ "${CLAUDE_CODE_REMOTE:-}" = true ] || [ "${KITHTOWN_FAN_OUT:-}" = 1 ] || return 1
  [ -n "$dir" ] && [ -d "$dir" ] || return 1
  [ -f "$dir/package.json" ] && return 1
  (
    unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
    git -C "$dir" rev-parse --git-dir >/dev/null 2>&1
  ) && return 1
  tmp="$(mktemp -d 2>/dev/null)" || return 0
  # shellcheck disable=SC2064
  trap "rm -rf '$tmp'" EXIT
  KITHTOWN_PATHS="$tmp/paths"
  : >"$KITHTOWN_PATHS"
  : >"$KITHTOWN_PATHS.op"
  # The hook's JSON, handed to each child as Claude Code would.
  [ -t 0 ] && : >"$tmp/stdin" || cat >"$tmp/stdin"
  for child in "$dir"/*/; do
    child="${child%/}"
    { [ -e "$child/.git" ] && [ -f "$child/package.json" ]; } || continue
    # Serial runs share KITHTOWN_FAN_OUT_BUDGET seconds (default 540, inside
    # hooks.json's 600): each child is cut off at what is left, and none starts
    # with under 30 left, so the PATH decision below always lands. Skipped
    # checkouts are named.
    left=$(( ${KITHTOWN_FAN_OUT_BUDGET:-540} - SECONDS ))
    if [ "$mode" != parallel ] && [ "$left" -lt 30 ]; then
      echo "[kithtown] ${child##*/}: skipped, out of session-start time; run \`bun install --frozen-lockfile\` there."
      continue
    fi
    off="$(kithtown_settings_env "$child" KITHTOWN_HOOKS_OFF)"
    [ -n "$off" ] || off="$(kithtown_settings_env "$child" SRDTOWN_HOOKS_OFF)"
    # A child's own status settings win; the parent folder's are not its.
    base="$(kithtown_settings_env "$child" KITHTOWN_BASE)"
    nightly="$(kithtown_settings_env "$child" KITHTOWN_NIGHTLY)"
    limit=()
    [ "$mode" != parallel ] && command -v timeout >/dev/null 2>&1 && limit=(timeout "$left")
    i=$((i + 1))
    if [ -f "$child/.claude/hooks/${script##*/}" ]; then
      echo "[kithtown] ${child##*/}: has its own .claude/hooks/${script##*/}, which a session started above it does not run; run it there by hand if needed." >"$tmp/out-$(printf %03d "$i")"
      [ "$mode" = parallel ] || cat "$tmp/out-$(printf %03d "$i")"
      continue
    fi
    if [ "$mode" = parallel ]; then
      (cd "$child" && CLAUDE_PROJECT_DIR="$child" KITHTOWN_IN="${child##*/}" \
        KITHTOWN_HOOKS_OFF="${KITHTOWN_HOOKS_OFF:-${SRDTOWN_HOOKS_OFF:-}} $off" KITHTOWN_PATHS="$KITHTOWN_PATHS" \
        KITHTOWN_BASE="$base" KITHTOWN_NIGHTLY="$nightly" \
        bash "$script" <"$tmp/stdin" >"$tmp/out-$(printf %03d "$i")" 2>&1) &
    else
      (cd "$child" && CLAUDE_PROJECT_DIR="$child" KITHTOWN_IN="${child##*/}" \
        KITHTOWN_HOOKS_OFF="${KITHTOWN_HOOKS_OFF:-${SRDTOWN_HOOKS_OFF:-}} $off" KITHTOWN_PATHS="$KITHTOWN_PATHS" \
        KITHTOWN_BASE="$base" KITHTOWN_NIGHTLY="$nightly" \
        "${limit[@]}" bash "$script" <"$tmp/stdin" 2>&1) ||
        echo "[kithtown] ${child##*/}: stopped (out of session-start time or failed); check it by hand."
    fi
  done
  wait
  [ "$mode" = parallel ] && cat "$tmp"/out-* 2>/dev/null
  kithtown_fan_in_paths
  rm -rf "$tmp"
  return 0
}

# kithtown_fan_in_paths: after a fan-out, put a pinned Bun first on PATH for
# later shells only when every checkout that named a Bun wants the same
# version; otherwise say which checkout needs which.
kithtown_fan_in_paths() {
  [ -n "${KITHTOWN_PATHS:-}" ] || return 0
  local versions dir ops
  if [ -s "$KITHTOWN_PATHS" ]; then
    versions="$(cut -d' ' -f1 "$KITHTOWN_PATHS" | sort -u)"
    if [ "$(echo "$versions" | wc -l)" -eq 1 ]; then
      dir="$(awk '$2 != "system" && $2 != "none" { print $2; exit }' "$KITHTOWN_PATHS")"
      [ -n "$dir" ] && kithtown_env_path "$dir"
    else
      echo "[kithtown] the checkouts pin different Buns, so PATH is left alone; in each, put its own first:"
      awk '$2 != "system" && $2 != "none" { print "[kithtown]   " $3 ": export PATH=\"" $2 ":$PATH\"" }' "$KITHTOWN_PATHS"
    fi
  fi
  if [ -s "$KITHTOWN_PATHS.op" ]; then
    ops="$(sort -u "$KITHTOWN_PATHS.op")"
    if [ "$(echo "$ops" | wc -l)" -eq 1 ]; then
      kithtown_env_path "$ops"
    else
      echo "[kithtown] the checkouts pin different 1Password CLIs, so PATH is left alone: $(echo "$ops" | tr '\n' ' ')"
    fi
  fi
}

# kithtown_env_path <dir>: <dir> first on PATH in every later tool shell
# ($CLAUDE_ENV_FILE is sourced before each one; ~/.bashrc returns early in
# non-interactive shells).
kithtown_env_path() {
  if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
    echo "export PATH=\"$1:\$PATH\"" >>"$CLAUDE_ENV_FILE"
  else
    echo "[kithtown] CLAUDE_ENV_FILE is unset; later shells need: export PATH=\"$1:\$PATH\""
  fi
}

# kithtown_settings_env <checkout> <key>: the value its own
# .claude/settings.json sets for <key> in `env`, or nothing. A session started
# in the checkout gets these from Claude Code; one started above it does not.
kithtown_settings_env() {
  local file="$1/.claude/settings.json"
  [ -f "$file" ] || return 0
  if command -v jq >/dev/null 2>&1; then
    jq -r --arg k "$2" '.env[$k] // empty' "$file" 2>/dev/null
  elif command -v bun >/dev/null 2>&1; then
    bun -e 'const e = (await Bun.file(process.argv[1]).json()).env ?? {}; process.stdout.write(String(e[process.argv[2]] ?? ""))' "$file" "$2" 2>/dev/null
  fi
  return 0
}

# kithtown_file_path: the file a tool call names, read from the hook's JSON on
# stdin. Prints nothing when there is none.
# Without jq it falls back to Bun. Returns 3 when it can read neither way, so
# a guard can say it is off rather than stay off in silence.
kithtown_file_path() {
  local expr='.tool_input.file_path // .tool_input.notebook_path // empty'
  if command -v jq >/dev/null 2>&1; then
    jq -r "$expr" 2>/dev/null || return 3
  elif command -v bun >/dev/null 2>&1; then
    bun -e 'const i = JSON.parse(await Bun.stdin.text()).tool_input ?? {}; process.stdout.write(i.file_path ?? i.notebook_path ?? "")' 2>/dev/null || return 3
  else
    return 3
  fi
}

# kithtown_root <path>: the git checkout that owns <path> (its nearest existing
# directory, since a Write may create the file and its folders). Prints
# nothing outside a checkout. A worktree nested in the project is its own root.
kithtown_root() {
  local dir
  dir="$(dirname "$1")"
  while [ ! -d "$dir" ] && [ "$dir" != "/" ] && [ "$dir" != "." ]; do
    dir="$(dirname "$dir")"
  done
  (
    unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
    git -C "$dir" rev-parse --show-toplevel 2>/dev/null
  )
}

# kithtown_real <path>: <path> with its existing directories resolved
# (symlinks, /tmp -> /private/tmp), so it compares with git's toplevel.
kithtown_real() {
  local dir="$1" rest=""
  while [ ! -d "$dir" ] && [ "$dir" != "/" ] && [ "$dir" != "." ]; do
    rest="/$(basename "$dir")$rest"
    dir="$(dirname "$dir")"
  done
  echo "$(cd "$dir" 2>/dev/null && pwd -P)$rest"
}

# kithtown_hash <file>: a hash of the file with whichever tool is present.
kithtown_hash() {
  { sha256sum "$1" 2>/dev/null || shasum -a 256 "$1" 2>/dev/null || cksum "$1" 2>/dev/null; } | cut -d' ' -f1
}

# kithtown_pin <artifact>: its sha256 in the repo's .claude/pins (current
# directory), or nothing. One `<artifact> <sha256>` per line, `#` comments.
kithtown_pin() {
  [ -f .claude/pins ] || return 0
  awk -v a="$1" '$1 == a { print $2; exit }' .claude/pins
}

# kithtown_bun_want: the Bun version the repo pins (`packageManager`, else
# `.bun-version`), or nothing.
kithtown_bun_want() {
  local want
  want="$(sed -n 's/.*"packageManager": *"bun@\([^"+]*\)[^"]*".*/\1/p' package.json 2>/dev/null | head -1)"
  [ -n "$want" ] || want="$(tr -d '[:space:]v' 2>/dev/null <.bun-version)"
  # Only a plain version: it ends up in a URL, a path and CLAUDE_ENV_FILE.
  [[ $want =~ ^[0-9]+\.[0-9]+\.[0-9]+[0-9A-Za-z.-]*$ ]] && echo "$want"
  return 0
}

# kithtown_bun_artifact <version>: `bun-<version>-<os>-<arch>` for this
# machine, or nothing on an OS or CPU Bun ships no build for.
kithtown_bun_artifact() {
  local os arch
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) return 0 ;;
  esac
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    aarch64 | arm64) arch=aarch64 ;;
    *) return 0 ;;
  esac
  echo "bun-$1-$os-$arch"
}

# kithtown_bun_prefix: where session-start installs the pinned Bun, keyed by
# its recorded hash so a re-pinned build is fetched afresh. Nothing when the
# repo records no build for this machine.
kithtown_bun_prefix() {
  local want art sha
  want="$(kithtown_bun_want)"
  [ -n "$want" ] || return 0
  art="$(kithtown_bun_artifact "$want")"
  [ -n "$art" ] || return 0
  sha="$(kithtown_pin "$art")"
  [ -n "$sha" ] || return 0
  echo "${HOME}/.local/share/kithtown-bun/$want-${sha:0:16}"
}

# kithtown_pinned_bun: put the Bun session-start installed for this repo first
# on PATH, so a hook runs the same Bun as the agent's shell. Does nothing when
# the repo pins none or it is not installed.
kithtown_pinned_bun() {
  local prefix
  prefix="$(kithtown_bun_prefix)"
  [ -n "$prefix" ] && [ -x "$prefix/bun" ] && export PATH="$prefix:$PATH"
  return 0
}

# kithtown_install: `bun install --frozen-lockfile` in the current directory
# when it has no node_modules (a worktree made mid-session has none). Prints
# the tail of a failure to stderr and returns 2.
#
# A failed install is reported once per checkout and lockfile: later calls
# return 1 without retrying (the caller skips its work) until bun.lock changes
# or node_modules appears.
kithtown_install() {
  [ -f package.json ] || return 0
  local marker output
  marker="${TMPDIR:-/tmp}/kithtown-install-failed-$(pwd -P | cksum | cut -d' ' -f1)-$(kithtown_hash bun.lock)"
  if [ -d node_modules ]; then
    rm -f "$marker"
    return 0
  fi
  [ -e "$marker" ] && return 1
  if ! output=$(bun install --frozen-lockfile 2>&1); then
    touch "$marker"
    {
      echo "bun install --frozen-lockfile failed in $PWD (not retried this session; run it yourself):"
      echo "$output" | tail -10
    } >&2
    return 2
  fi
}
