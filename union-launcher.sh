#!/bin/sh
# Union launcher — runs the unpacked Linux build without AppImage.
# Usage: ./union-launcher.sh [args...]  e.g. ./union-launcher.sh --vault /path/to/vault
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
BIN="$ROOT/dist-app/linux-unpacked/union"
if [ ! -x "$BIN" ]; then
  for d in "$ROOT"/dist-app/linux*-unpacked; do
    if [ -x "$d/union" ]; then BIN="$d/union"; break; fi
  done
fi
if [ ! -x "$BIN" ]; then
  echo "Union: no build found at $ROOT/dist-app/linux*-unpacked/union" >&2
  echo "Run 'npm run app:build' first." >&2
  exit 1
fi
exec "$BIN" "$@"
