#!/usr/bin/env sh
set -eu

APP_DIRECTORY=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
APP_PORT=${APP_PORT:-8000}

if ! command -v python3 >/dev/null 2>&1; then
  printf '%s\n' 'Python 3 is required to launch Critical Facilities Lab.' >&2
  exit 1
fi

python3 "$APP_DIRECTORY/local_server.py" --directory "$APP_DIRECTORY/www" --port "$APP_PORT" &
SERVER_PID=$!
sleep 1

if command -v open >/dev/null 2>&1; then
  open "http://127.0.0.1:$APP_PORT/"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://127.0.0.1:$APP_PORT/" >/dev/null 2>&1 || true
fi

printf 'Serving at http://127.0.0.1:%s/ (press Ctrl+C to stop).\n' "$APP_PORT"
wait "$SERVER_PID"
