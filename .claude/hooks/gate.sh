#!/usr/bin/env bash
# Factory gate (Claude Code Stop hook): Claude may not finish a turn while typecheck or unit
# tests are red. Exit 2 blocks the stop and hands stderr back to Claude to fix.
#
# - Skips when the code is exactly what last passed (Q&A turns cost nothing).
# - Gives up after 3 consecutive blocks in one session, so an unfixable failure can't loop forever;
#   it then lets the turn end and says so.
set -uo pipefail

input=$(cat)
session=$(printf '%s' "$input" | sed -n 's/.*"session_id" *: *"\([^"]*\)".*/\1/p')
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0

state="${TMPDIR:-/tmp}/claude-gate-$(printf '%s' "$root" | shasum | cut -c1-12)"
mkdir -p "$state"

# Fingerprint of the working tree: HEAD + tracked diff + untracked file contents.
key=$( { git rev-parse HEAD; git diff HEAD; git ls-files --others --exclude-standard -z | xargs -0 shasum 2>/dev/null; } | shasum | cut -c1-40)
[ "$(cat "$state/passed" 2>/dev/null)" = "$key" ] && exit 0

# Node 22+ (AI SDK v7, .nvmrc). Hooks don't inherit an interactive shell's nvm.
if [ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -lt 22 ]; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  # shellcheck disable=SC1091
  [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" >/dev/null && nvm use >/dev/null 2>&1
fi

out=$( { yarn -s typecheck && yarn -s test; } 2>&1 )
if [ $? -eq 0 ]; then
  echo "$key" > "$state/passed"
  rm -f "$state/blocks-$session"
  exit 0
fi

blocks=$(( $(cat "$state/blocks-$session" 2>/dev/null || echo 0) + 1 ))
echo "$blocks" > "$state/blocks-$session"
if [ "$blocks" -gt 3 ]; then
  rm -f "$state/blocks-$session"
  echo "Factory gate still red after 3 attempts; letting the turn end. Tell the user typecheck/unit tests are failing." >&2
  exit 0
fi

{
  echo "Factory gate: typecheck or unit tests are failing (attempt $blocks of 3). Fix them before finishing."
  echo "$out" | tail -n 60
} >&2
exit 2
