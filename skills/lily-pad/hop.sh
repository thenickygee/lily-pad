#!/bin/sh
# Reads a prompt on stdin, then clears the agent's chat in this tmux pane and
# submits the prompt, after the agent has finished its reply.
# LILY_PAD_CLEAR sets the clear command (default /clear).
[ -n "$TMUX_PANE" ] || {
  echo "not inside tmux" >&2; exit 1
}
prompt=$(cat)
[ -n "$prompt" ] || {
  echo "empty prompt" >&2; exit 1
}
pane=$TMUX_PANE
clear_command=${LILY_PAD_CLEAR:-/clear}

running() { tmux display-message -p -t "$pane" '#{pane_current_command}'; }
agent=$(running) && [ -n "$agent" ] || {
  echo "cannot reach tmux pane $pane" >&2; exit 1
}

# If the agent has quit, anything typed would go to a shell.
check() { [ "$(running)" = "$agent" ] || exit 1; }

(
  sleep 5
  check
  tmux send-keys -t "$pane" -l "$clear_command"
  sleep 1
  check
  tmux send-keys -t "$pane" Enter
  sleep 2
  check
  printf '%s' "$prompt" | tmux load-buffer -b "lily-pad$pane" -
  tmux paste-buffer -p -d -b "lily-pad$pane" -t "$pane"
  sleep 1
  check
  tmux send-keys -t "$pane" Enter
) >/dev/null 2>&1 &
