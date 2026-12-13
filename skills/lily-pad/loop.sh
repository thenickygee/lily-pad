#!/bin/sh
# Usage: loop.sh <plan.md>
# Starts one fresh headless agent run per phase until the plan has no unticked
# boxes. Run it from the project folder.
# LILY_PAD_AGENT sets the agent command; the prompt is added as its last argument.
[ $# -eq 1 ] && [ -f "$1" ] || {
  echo "usage: loop.sh <plan.md>" >&2; exit 2
}
plan=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
agent=${LILY_PAD_AGENT:-claude -p --permission-mode acceptEdits}

# Counts boxes outside fenced code blocks, so examples in the plan are ignored.
boxes() {
  awk -v mark="$1" '
    /^[[:space:]]*(```|~~~)/ { fenced = !fenced; next }
    !fenced && $0 ~ "^[[:space:]]*([-*+]|[0-9]+[.)])[[:space:]]+\\[" mark "\\]" { n++ }
    END { print n + 0 }
  ' "$plan"
}

stop() {
  echo "🐸 lily-pad: $1" >&2; exit 1
}

out=$(mktemp) && status=$(mktemp) || exit 1
trap 'rm -f "$out" "$status"' EXIT
trap 'exit 130' INT TERM

run=0
while [ "$(boxes ' ')" -gt 0 ]; do
  run=$((run + 1))
  ticked=$(boxes '[xX]')
  echo "🐸 lily-pad: run $run, $(boxes ' ') unticked" >&2

  {
    LILY_PAD_LOOP=1 eval "$agent \"\$(printf 'use the lily-pad skill on %s' \"\$plan\")\"" </dev/null
    echo $? >"$status"
  } | tee "$out"

  code=$(cat "$status")
  [ "$code" = 0 ] || stop "stopped, the agent exited with $code"
  grep -q '^[[:space:]]*LILY-PAD: NEEDS REVIEW[[:space:]]*$' "$out" && stop "stopped, the agent needs a review"
  [ "$(boxes '[xX]')" -gt "$ticked" ] || stop "stopped, the run ticked no box"
done
echo "🐸 lily-pad: no unticked boxes left" >&2
