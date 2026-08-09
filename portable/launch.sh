#!/usr/bin/env sh
set -eu

APP_DIRECTORY=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
APP_PORT=${APP_PORT:-8000}

if ! command -v python3 >/dev/null 2>&1; then
  printf '%s\n' 'Python 3 is required to launch Critical Facilities Lab.' >&2
  exit 1
fi

exec python3 -u "$APP_DIRECTORY/local_server.py" \
  --directory "$APP_DIRECTORY/www" \
  --port "$APP_PORT" \
  --open-browser
