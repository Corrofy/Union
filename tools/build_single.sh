#!/bin/sh
# Build one shareable Linux file: dist-app/union
#
# Electron needs its resources on disk, so this is a self-extracting executable:
# a tiny POSIX shell stub followed by a gzipped tar of linux-unpacked. On first
# run it extracts once into $XDG_CACHE_HOME/union and execs the real binary.
# Later runs go straight to the extracted app. One file to copy; no AppImage.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
SRC="${UNION_APP_DIR:-$ROOT/dist-app/linux-unpacked}"
if [ ! -x "$SRC/union" ]; then
  for d in "$ROOT"/dist-app/linux*-unpacked; do
    if [ -x "$d/union" ]; then SRC="$d"; break; fi
  done
fi
OUT="$ROOT/dist-app/union"
[ -x "$SRC/union" ] || {
  echo "tools/build_single.sh: no build at $ROOT/dist-app/linux*-unpacked/union" >&2
  echo "Run 'npm run app:build' first." >&2
  exit 1
}

if command -v node >/dev/null 2>&1; then
  VERSION=$(node -p "require('$ROOT/package.json').version")
else
  VERSION=$(ELECTRON_RUN_AS_NODE=1 "$ROOT/node_modules/electron/dist/electron" -p "require('$ROOT/package.json').version")
fi
STUB=$(mktemp "${TMPDIR:-/tmp}/union-stub.XXXXXX")
PAYLOAD=$(mktemp "${TMPDIR:-/tmp}/union-payload.XXXXXX")
trap 'rm -f "$STUB" "$PAYLOAD"' EXIT HUP INT TERM

echo "tools/build_single.sh: packing $SRC -> $PAYLOAD"
tar -C "$SRC" -czf "$PAYLOAD" .
payload_bytes=$(wc -c <"$PAYLOAD" | tr -d ' ')

# Fixed-width placeholders so filling them in cannot move the payload.
cat >"$STUB" <<'STUB'
#!/bin/sh
# Union — single-file Linux build. Extract once, then launch.
# Cache: ${XDG_CACHE_HOME:-$HOME/.cache}/union
set -eu

VERSION=@VERSION@
PAYLOAD_SIZE=00000000000000000
PAYLOAD_OFFSET=00000000000000000

pad=${XDG_CACHE_HOME:-${HOME:-/tmp}/.cache}/union
size=$(printf '%s' "$PAYLOAD_SIZE" | sed 's/^0*//')
offset=$(printf '%s' "$PAYLOAD_OFFSET" | sed 's/^0*//')
dest="$pad/union-$VERSION-$size"

if [ ! -x "$dest/union" ] || [ ! -f "$dest/.union-ready" ]; then
  mkdir -p "$pad"
  tmp="$pad/.extract.$$"
  rm -rf "$tmp"
  mkdir -p "$tmp"
  trap 'rm -rf "$tmp"' EXIT HUP INT TERM
  tail -c "+$((offset + 1))" "$0" | tar -xz -C "$tmp"
  : >"$tmp/.union-ready"
  [ ! -e "$dest" ] || rm -rf "$dest"
  mv "$tmp" "$dest"
  trap : EXIT HUP INT TERM
fi

[ "${UNION_EXTRACT_ONLY:-}" = 1 ] && exit 0

exec "$dest/union" "$@"
STUB

# Fill the version, then measure the finished stub before writing the fixed-width offset.
# shellcheck disable=SC2059
size_field=$(printf '%017d' "$payload_bytes")
sed -i "s|^VERSION=.*|VERSION=$VERSION|; s/^PAYLOAD_SIZE=.*/PAYLOAD_SIZE=$size_field/" "$STUB"
stub_bytes=$(wc -c <"$STUB" | tr -d ' ')
# shellcheck disable=SC2059
off_field=$(printf '%017d' "$stub_bytes")
sed -i "s/^PAYLOAD_OFFSET=.*/PAYLOAD_OFFSET=$off_field/" "$STUB"
[ "$(wc -c <"$STUB" | tr -d ' ')" = "$stub_bytes" ] || {
  echo "tools/build_single.sh: stub size changed while writing its offset" >&2
  exit 1
}

cat "$STUB" "$PAYLOAD" >"$OUT"
chmod 755 "$OUT"

final_bytes=$(wc -c <"$OUT" | tr -d ' ')
echo "tools/build_single.sh: wrote $OUT ($final_bytes bytes)"
echo "First launch extracts the app once, then runs normally."
