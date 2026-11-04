#!/bin/bash
# usage: cx.sh <window id> <text>  types into the Codex TUI and submits.
# usage: cx.sh <window id>         prints the last lines of the screen.
if [ -n "$2" ]; then
  osascript - "$1" "$2" <<'E'
on run argv
  tell application "Terminal" to do script (item 2 of argv) in tab 1 of window id ((item 1 of argv) as integer)
end run
E
  sleep 1.5
  osascript -e "tell application \"Terminal\" to do script \"\" in tab 1 of window id $1" >/dev/null
else
  osascript -e "tell application \"Terminal\" to get contents of tab 1 of window id $1" | grep -v '^\s*$' | tail -18
fi
