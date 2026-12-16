#!/bin/bash
# SessionStart: make a fresh checkout or container able to run the repo.
#
#   * Installs the Bun the repo pins (`packageManager` or `.bun-version`) when
#     the Bun on PATH differs and the repo records that build's sha256 in
#     `.claude/pins`; otherwise only says so.
#   * Installs the 1Password CLI when OP_SERVICE_ACCOUNT_TOKEN is set, `op` is
#     missing and `.claude/pins` records an `op` build.
#   * Installs dependencies (`bun install --frozen-lockfile`, which never
#     rewrites bun.lock) when node_modules is empty or bun.lock changed since
#     the last install.
#   * NEVER fails the session: every problem prints a note and exits 0.
#   * In a folder of checkouts (a multi-repo cloud session), does all this for
#     each one, in folder order; later shells get a pinned Bun only when every
#     checkout wants the same version (kithtown_fan_out in lib.sh).
#
# `.claude/pins` holds one `<artifact> <sha256>` per line (`#` comments):
#   bun-<version>-<linux|darwin>-<x64|aarch64>   the GitHub release zip
#   op-<version>-<amd64|arm64>                   the 1Password CLI Linux zip
# A fetched binary runs only when its sha256 is the one recorded there: the
# version is a pointer, the hash is the artifact. An unrecorded build is never
# fetched. KITHTOWN_BUN_RELEASES replaces Bun's GitHub releases URL (tests).

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
# Before kithtown_off: in a folder of checkouts, .claude/hooks/ is the user's
# own config, not a repo's hook; each child checks its own.
kithtown_fan_out "${BASH_SOURCE[0]}" serial && exit 0
kithtown_off session-start && exit 0

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}" || exit 0
[ -f package.json ] || exit 0

note() { echo "[kithtown]${KITHTOWN_IN:+ $KITHTOWN_IN:} $*"; }

# verified <artifact> <file>: the file is the recorded build. Prints why not.
verified() {
  local want have
  want="$(kithtown_pin "$1")"
  have="$(kithtown_hash "$2")"
  if [ -z "$want" ] || [ "$have" != "$want" ]; then
    note "$1 has sha256 ${have:-unreadable}, not the recorded ${want:-(none)}; refusing to install it."
    return 1
  fi
}
# on_path <dir>: put <dir> first on PATH here and for later tool shells. In a
# fan-out the parent decides for later shells (kithtown_fan_in_paths).
on_path() {
  export PATH="$1:$PATH"
  [ -n "${KITHTOWN_PATHS:-}" ] || kithtown_env_path "$1"
}

WANT="$(kithtown_bun_want)"
HAVE="$(bun --version 2>/dev/null)"

if [ -n "$WANT" ] && [ "$HAVE" != "$WANT" ]; then
  ART="$(kithtown_bun_artifact "$WANT")"
  OS_ARCH="${ART#bun-"$WANT"-}"
  PREFIX="$(kithtown_bun_prefix)"
  if [ -z "$PREFIX" ]; then
    note "Bun ${HAVE:-(none)} is on PATH; this repo pins $WANT. If bun.lock will not read, install $WANT."
  else
    if [ ! -x "$PREFIX/bun" ]; then
      note "Bun ${HAVE:-(none)} is on PATH; this repo pins $WANT. Installing it..."
      # Its own temp folder beside the destination, so sessions starting
      # together never share files and the finished binary lands by an
      # atomic rename on the same filesystem.
      mkdir -p "${PREFIX%/*}"
      BUN_TMP="$(mktemp -d "${PREFIX%/*}/.tmp.XXXXXX")"
      if curl -fsSL --max-time 180 -o "$BUN_TMP/bun.zip" \
        "${KITHTOWN_BUN_RELEASES:-https://github.com/oven-sh/bun/releases/download}/bun-v$WANT/bun-$OS_ARCH.zip" &&
        verified "$ART" "$BUN_TMP/bun.zip" &&
        unzip -oq "$BUN_TMP/bun.zip" -d "$BUN_TMP" &&
        chmod +x "$BUN_TMP/bun-$OS_ARCH/bun" &&
        [ "$("$BUN_TMP/bun-$OS_ARCH/bun" --version 2>/dev/null)" = "$WANT" ] &&
        mkdir -p "$PREFIX" && mv -f "$BUN_TMP/bun-$OS_ARCH/bun" "$PREFIX/bun"; then
        :
      else
        note "could not install Bun $WANT (or it would not run here); until it is installed bun.lock may not read."
      fi
      rm -rf "$BUN_TMP"
    fi
    if [ -x "$PREFIX/bun" ]; then
      on_path "$PREFIX"
      [ -n "${KITHTOWN_PATHS:-}" ] && echo "$WANT $PREFIX ${KITHTOWN_IN:-}" >>"$KITHTOWN_PATHS"
      note "Bun $(bun --version 2>/dev/null) is now first on PATH."
    elif [ -n "${KITHTOWN_PATHS:-}" ]; then
      echo "$WANT none ${KITHTOWN_IN:-}" >>"$KITHTOWN_PATHS"
    fi
  fi
  [ -z "$PREFIX" ] && [ -n "${KITHTOWN_PATHS:-}" ] && echo "$WANT none ${KITHTOWN_IN:-}" >>"$KITHTOWN_PATHS"
elif [ -n "${KITHTOWN_PATHS:-}" ] && [ -n "$WANT" ]; then
  # Pins the Bun on PATH. (A checkout that pins none runs on any, so it
  # records nothing and never holds another's pinned Bun off PATH.)
  echo "$WANT system ${KITHTOWN_IN:-}" >>"$KITHTOWN_PATHS"
fi

if [ -n "${OP_SERVICE_ACCOUNT_TOKEN:-}" ] && ! command -v op >/dev/null 2>&1 && [ "$(uname -s)" = Linux ]; then
  case "$(uname -m)" in
    x86_64) OP_ARCH=amd64 ;;
    aarch64 | arm64) OP_ARCH=arm64 ;;
    *) OP_ARCH="" ;;
  esac
  OP_ART="$([ -f .claude/pins ] && awk -v s="-$OP_ARCH" '$1 ~ /^op-/ && substr($1, length($1) - length(s) + 1) == s { print $1; exit }' .claude/pins)"
  if [ -n "$OP_ARCH" ] && [ -n "$OP_ART" ]; then
    OP_VERSION="${OP_ART#op-}"
    OP_VERSION="${OP_VERSION%-"$OP_ARCH"}"
    OP_SHA="$(kithtown_pin "$OP_ART")"
    OP_DIR="${HOME}/.local/share/kithtown-op/$OP_VERSION-${OP_SHA:0:16}"
    mkdir -p "${OP_DIR%/*}"
    OP_TMP="$(mktemp -d "${OP_DIR%/*}/.tmp.XXXXXX")"
    if [ -x "$OP_DIR/op" ] || {
      curl -fsSL --max-time 60 -o "$OP_TMP/op.zip" \
        "https://cache.agilebits.com/dist/1P/op2/pkg/v$OP_VERSION/op_linux_${OP_ARCH}_v$OP_VERSION.zip" &&
        verified "$OP_ART" "$OP_TMP/op.zip" &&
        unzip -oq "$OP_TMP/op.zip" -d "$OP_TMP" &&
        chmod 0755 "$OP_TMP/op" && mkdir -p "$OP_DIR" && mv -f "$OP_TMP/op" "$OP_DIR/op"
    }; then
      export PATH="$OP_DIR:$PATH"
      if [ -n "${KITHTOWN_PATHS:-}" ]; then
        echo "$OP_DIR" >>"$KITHTOWN_PATHS.op"
      else
        kithtown_env_path "$OP_DIR"
      fi
      note "1Password CLI $(op --version 2>/dev/null) is on PATH."
    else
      note "could not install the 1Password CLI $OP_VERSION."
    fi
    rm -rf "$OP_TMP"
  fi
fi

command -v bun >/dev/null 2>&1 || {
  note "Bun is not on PATH; install it (https://bun.sh) before running this repo's scripts."
  exit 0
}

[ -f bun.lock ] || [ -f bun.lockb ] || exit 0
LOCK=bun.lock
[ -f "$LOCK" ] || LOCK=bun.lockb
STAMP=node_modules/.kithtown-lockhash
LOCKHASH="$(kithtown_hash "$LOCK")"
if [ -z "$LOCKHASH" ] || [ ! -d node_modules ] || [ -z "$(ls -A node_modules 2>/dev/null | head -1)" ] ||
  [ "$(cat "$STAMP" 2>/dev/null)" != "$LOCKHASH" ]; then
  note "installing dependencies (frozen lockfile)..."
  LOG="$(mktemp)"
  if bun install --frozen-lockfile >"$LOG" 2>&1; then
    mkdir -p node_modules && echo "$LOCKHASH" >"$STAMP"
    note "dependencies installed."
  else
    note "bun install --frozen-lockfile FAILED. Last lines:"
    tail -15 "$LOG" | sed "s/^/[kithtown]${KITHTOWN_IN:+ $KITHTOWN_IN:}   /"
    note "'Unknown lockfile version' means the Bun on PATH is older than the one that wrote bun.lock."
  fi
  rm -f "$LOG"
fi

exit 0
