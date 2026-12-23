#!/usr/bin/env sh
set -eu

# Install Union (Linux x86_64/aarch64). Downloads the release archive, verifies
# its checksum when SHA256SUMS is published, installs the `union` binary to
# ~/.local/bin and adds the desktop entry and icon theme.

REPO="${UNION_REPO:-Corrofy/Union}"
VERSION="${UNION_VERSION:-latest}" # e.g. v0.15.0 or "latest"
INSTALL_DIR="${UNION_INSTALL_DIR:-$HOME/.local/bin}"
BIN_NAME="union"
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

usage() {
  cat <<'USAGE'
Install Union (Linux).

When run from a checkout that has dist-app/union, installs that local build.
Otherwise downloads the release archive and installs its binary, desktop entry,
and icon theme.

Environment variables:
  UNION_REPO         GitHub repo, default: Corrofy/Union
  UNION_VERSION      Release tag like v0.15.0, or "latest" (default)
  UNION_INSTALL_DIR  Install directory, default: ~/.local/bin
  UNION_BIN          Path to a local binary to install (skips download)

Example:
  curl -fsSL https://raw.githubusercontent.com/Corrofy/Union/main/install.sh | sh
  UNION_VERSION=v0.15.0 sh install.sh
USAGE
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
esac

os="$(uname -s)"
arch="$(uname -m)"
case "$os" in
  Linux) ;;
  *) echo "Union installer supports Linux only (got $os)." >&2; exit 1 ;;
esac
case "$arch" in
  x86_64|amd64) asset_arch="x86_64" ;;
  aarch64|arm64) asset_arch="aarch64" ;;
  *) echo "Unsupported architecture: $arch (need x86_64 or aarch64)." >&2; exit 1 ;;
esac
asset="union-linux-${asset_arch}.tar.gz"

tmp="$(mktemp -d "${TMPDIR:-/tmp}/union-install.XXXXXX")"
cleanup() { rm -rf "$tmp"; }
trap cleanup EXIT INT TERM

download() {
  dl_url="$1"
  out="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fL --proto '=https' --tlsv1.2 -o "$out" "$dl_url"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$out" "$dl_url"
  else
    echo "Need curl or wget to download Union." >&2
    exit 1
  fi
}

src=""
desktop_root=""
if [ -n "${UNION_BIN:-}" ]; then
  if [ ! -f "$UNION_BIN" ]; then
    echo "No file at UNION_BIN: $UNION_BIN" >&2
    exit 1
  fi
  src="$UNION_BIN"
elif [ -f "$ROOT/electron/source.cjs" ] && [ -f "$ROOT/dist-app/union" ]; then
  echo "Installing local Union build: $ROOT/dist-app/union"
  src="$ROOT/dist-app/union"
  desktop_root="$ROOT"
else
  if [ "$VERSION" = "latest" ]; then
    base="https://github.com/${REPO}/releases/latest/download"
  else
    base="https://github.com/${REPO}/releases/download/${VERSION}"
  fi
  url="${base}/${asset}"
  echo "Installing Union ($asset) from ${REPO} (${VERSION})..."
  if ! download "$url" "$tmp/$asset"; then
    echo "Download failed. Check releases at https://github.com/${REPO}/releases" >&2
    exit 1
  fi
  if download "${base}/SHA256SUMS" "$tmp/SHA256SUMS" 2>/dev/null; then
    want=$(awk -v a="$asset" '$2 == a { print $1; exit }' "$tmp/SHA256SUMS" || true)
    if [ -n "$want" ] && command -v sha256sum >/dev/null 2>&1; then
      got=$(sha256sum "$tmp/$asset" | awk '{ print $1 }')
      if [ "$got" != "$want" ]; then
        echo "Checksum mismatch: expected $want, got $got" >&2
        exit 1
      fi
    fi
  fi
  mkdir -p "$tmp/unpack"
  tar -xzf "$tmp/$asset" -C "$tmp/unpack"
  dir=$(find "$tmp/unpack" -mindepth 1 -maxdepth 1 -type d | head -n 1)
  if [ -z "$dir" ] || [ ! -f "$dir/union" ]; then
    echo "The archive does not contain a union binary." >&2
    exit 1
  fi
  src="$dir/union"
  desktop_root="$dir"
fi

mkdir -p "$INSTALL_DIR"
install -m 755 "$src" "$INSTALL_DIR/$BIN_NAME"

if [ -n "$desktop_root" ] && [ -f "$desktop_root/install.sh" ]; then
  bash "$desktop_root/install.sh" --binary "$INSTALL_DIR/$BIN_NAME" || true
elif [ -f "$ROOT/tools/linux-desktop/install.sh" ]; then
  bash "$ROOT/tools/linux-desktop/install.sh" --binary "$INSTALL_DIR/$BIN_NAME" || true
fi

echo "Installed: $INSTALL_DIR/$BIN_NAME"
case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *) echo "Add to PATH: export PATH=\"$INSTALL_DIR:\$PATH\"" ;;
esac
echo "Run: $BIN_NAME --help"
