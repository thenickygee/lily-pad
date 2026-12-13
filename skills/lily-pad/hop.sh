#!/bin/sh
# Reads a prompt on stdin, then clears the agent's chat in its tmux pane and
# submits the prompt, after the agent has finished its reply.
# LILY_PAD_CLEAR sets the clear command (default /clear).
#
# The typing is done by a job the tmux server runs, because Codex kills a
# command's background processes when the command ends.
#
# Codex also runs commands in a shared background server, so TMUX and TMUX_PANE
# can name another chat's pane. Under Codex this prints a marker for the agent
# to repeat in its reply, and types only into the pane that shows it.

tm() { tmux ${socket:+-S "$socket"} "$@"; }
running() { tm display-message -p -t "$pane" '#{pane_current_command}'; }

codex_panes() {
  for server in "${TMUX_TMPDIR:-/tmp}/tmux-$(id -u)"/*; do
    tmux -S "$server" list-panes -a -F "$server|#{pane_id}|#{pane_current_command}" 2>/dev/null
  done | grep -E '\|([^|]*codex[^|]*|node)$'
}

# Sets socket and pane if exactly one Codex pane shows the marker and is idle.
find_marked_pane() {
  found=0
  while IFS='|' read -r server id _; do
    screen=$(tmux -S "$server" capture-pane -p -J -t "$id" 2>/dev/null)
    case $screen in
    *"esc to interrupt"*) ;;
    *"$marker"*) found=$((found + 1)) socket=$server pane=$id ;;
    esac
  done <<PANES
$(codex_panes)
PANES
  [ "$found" = 1 ]
}

# If the agent has quit, anything typed would go to a shell.
check() { [ "$(running)" = "$agent" ] || exit 1; }

send() {
  prompt_file=$1 clear_command=$2 marker=$3 socket=$4 pane=$5 agent=$6
  prompt=$(cat "$prompt_file")
  rm -f "$prompt_file"
  sleep 5
  if [ -n "$marker" ]; then
    tries=0
    until find_marked_pane; do
      tries=$((tries + 1))
      [ "$tries" -lt 60 ] || exit 1
      sleep 1
    done
    agent=$(running)
  fi
  check
  tm send-keys -t "$pane" -l "$clear_command"
  sleep 1
  check
  tm send-keys -t "$pane" Enter
  sleep 2
  check
  printf '%s' "$prompt" | tm load-buffer -b "lily-pad$pane" -
  tm paste-buffer -p -d -b "lily-pad$pane" -t "$pane"
  sleep 1
  check
  tm send-keys -t "$pane" Enter
}

if [ "$1" = --send ]; then
  shift
  send "$@"
  exit
fi

prompt=$(cat)
[ -n "$prompt" ] || {
  echo "empty prompt" >&2; exit 1
}

marker='' socket='' pane='' agent=''
if [ -n "$CODEX_THREAD_ID" ]; then
  panes=$(codex_panes) || {
    echo "cannot reach a tmux pane running Codex" >&2; exit 1
  }
  server=${panes%%|*}
  marker="lp-$$-$(date +%s)"
else
  [ -n "$TMUX_PANE" ] || {
    echo "not inside tmux" >&2; exit 1
  }
  pane=$TMUX_PANE
  server=${TMUX%%,*}
  agent=$(running) && [ -n "$agent" ] || {
    echo "cannot reach tmux pane $pane" >&2; exit 1
  }
fi

prompt_file=$(mktemp) || exit 1
printf '%s' "$prompt" >"$prompt_file"

quote() { printf "'%s' " "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"; }
job="PATH=$(quote "$PATH") TMUX_TMPDIR=$(quote "$TMUX_TMPDIR") sh"
for arg in "$0" --send "$prompt_file" "${LILY_PAD_CLEAR:-/clear}" "$marker" "$socket" "$pane" "$agent"; do
  job="$job $(quote "$arg")"
done

# run-shell expands #{...}, and reports a failed job in the pane.
tmux -S "$server" run-shell -b "$(printf '%s' "$job" | sed 's/#/##/g') >/dev/null 2>&1 || true" || {
  rm -f "$prompt_file"
  echo "cannot start the hop through tmux" >&2; exit 1
}
[ -z "$marker" ] || echo "marker: $marker"
