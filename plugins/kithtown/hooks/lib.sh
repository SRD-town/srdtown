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
  echo "$want"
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
