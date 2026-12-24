#!/usr/bin/env sh
# Install Union on Linux or macOS, or start the Windows installer from Git Bash.
#
# Union comes in two editions:
#   bloatless  the small, fast Linux app (no AI, browser, cloud or updater)
#   full       the complete original app, with every feature, for Linux, macOS and Windows
#
# With no --edition (or UNION_EDITION), this asks which one to install.
#   sh install.sh --edition full
#   UNION_EDITION=bloatless sh install.sh
set -eu

REPO="${UNION_REPO:-Corrofy/Union}"
EDITION="${UNION_EDITION:-}"
INSTALL_DIR="${UNION_INSTALL_DIR:-$HOME/.local/bin}"
# The bloatless app's release, and the full app's release. Both are tags in the same repository.
BLOATLESS_VERSION="${UNION_VERSION:-latest}"
FULL_VERSION="${UNION_FULL_VERSION:-full-v0.16.0}"
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
BIN_NAME="union"

usage() {
  cat <<'USAGE'
Install Union.

Editions:
  bloatless  Small, fast, local-only Markdown app. Linux only.
  full       The complete original app with every feature. Linux, macOS and Windows.

Usage:
  sh install.sh [--edition bloatless|full]

Environment:
  UNION_EDITION       bloatless or full (skips the question)
  UNION_REPO          GitHub repository, default: Corrofy/Union
  UNION_VERSION       Bloatless release tag, default: latest
  UNION_FULL_VERSION  Full release tag, default: full-v0.16.0
  UNION_INSTALL_DIR   Where the `union` command goes, default: ~/.local/bin
  UNION_FULL_DIR      Where the full Linux app is unpacked, default: ~/.local/share/union-full
  UNION_BIN           A local bloatless binary to install (skips the download)

Examples:
  curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | sh
  curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | UNION_EDITION=full sh
  sh install.sh --edition full
USAGE
}

while [ $# -gt 0 ]; do
  case "$1" in
    --edition) EDITION=${2:?--edition needs bloatless or full}; shift 2 ;;
    --edition=*) EDITION=${1#--edition=}; shift ;;
    --full) EDITION=full; shift ;;
    --bloatless) EDITION=bloatless; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

os="$(uname -s)"
case "$os" in
  Linux) platform=linux ;;
  Darwin) platform=mac ;;
  MINGW*|MSYS*|CYGWIN*) platform=windows ;;
  *) echo "Union supports Linux, macOS and Windows (got $os)." >&2; exit 1 ;;
esac

ask_edition() {
  # stdin is the script when this runs as `curl ... | sh`, so ask the terminal directly.
  if [ -r /dev/tty ]; then
    {
      echo
      echo "Which Union edition do you want?"
      echo "  1) Bloatless - small and fast, local notes only (Linux only)"
      echo "  2) Full      - the complete app with every feature (Linux, macOS, Windows)"
      printf "Choice [1/2] (default 1): "
    } > /dev/tty
    if answer=$(read -r line < /dev/tty; printf '%s' "$line"); then :; else answer=1; fi
  else
    answer=1
  fi
  case "$answer" in
    2|full|Full|FULL|bloated|Bloat|bloated) EDITION=full ;;
    1|""|bloatless|Bloatless|lite|Lite) EDITION=bloatless ;;
    *) echo "I did not understand '$answer'; using bloatless." >&2; EDITION=bloatless ;;
  esac
}

if [ -z "$EDITION" ]; then
  ask_edition
fi
case "$EDITION" in
  full|bloated) EDITION=full ;;
  bloatless|lite) EDITION=bloatless ;;
  *) echo "Unknown edition: $EDITION (use bloatless or full)." >&2; exit 2 ;;
esac

if [ "$platform" != linux ] && [ "$EDITION" = bloatless ]; then
  echo "The bloatless edition is Linux only; installing the full edition on this $os machine."
  EDITION=full
fi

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

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{ print $1 }'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{ print $1 }'
  else
    echo ""
  fi
}

check_sum() {
  archive="$1"
  sums="$2"
  name="$3"
  [ -f "$sums" ] || return 0
  want=$(awk -v a="$name" '$2 == a { print $1; exit }' "$sums" 2>/dev/null || true)
  [ -n "$want" ] || return 0
  got=$(sha256 "$archive")
  [ -n "$got" ] || return 0
  if [ "$got" != "$want" ]; then
    echo "Checksum mismatch for $name: expected $want, got $got" >&2
    exit 1
  fi
}

tmp="$(mktemp -d "${TMPDIR:-/tmp}/union-install.XXXXXX")"
cleanup() { rm -rf "$tmp"; }
trap cleanup EXIT INT TERM

# ---------------------------------------------------------------- bloatless
install_bloatless() {
  case "$(uname -m)" in
    x86_64|amd64) asset_arch="x86_64" ;;
    aarch64|arm64) asset_arch="aarch64" ;;
    *) echo "Unsupported architecture: $(uname -m) (need x86_64 or aarch64)." >&2; exit 1 ;;
  esac
  asset="union-linux-${asset_arch}.tar.gz"

  src=""
  desktop_root=""
  if [ -n "${UNION_BIN:-}" ]; then
    [ -f "$UNION_BIN" ] || { echo "No file at UNION_BIN: $UNION_BIN" >&2; exit 1; }
    src="$UNION_BIN"
  elif [ -f "$ROOT/electron/source.cjs" ] && [ -f "$ROOT/dist-app/union" ]; then
    echo "Installing the local bloatless build: $ROOT/dist-app/union"
    src="$ROOT/dist-app/union"
    desktop_root="$ROOT"
  else
    if [ "$BLOATLESS_VERSION" = latest ]; then
      base="https://github.com/${REPO}/releases/latest/download"
    else
      base="https://github.com/${REPO}/releases/download/${BLOATLESS_VERSION}"
    fi
    url="${base}/${asset}"
    echo "Installing Union bloatless (${asset}) from ${REPO} (${BLOATLESS_VERSION})..."
    download "$url" "$tmp/$asset" || {
      echo "Download failed. Check releases at https://github.com/${REPO}/releases" >&2
      exit 1
    }
    download "${base}/SHA256SUMS" "$tmp/SHA256SUMS" 2>/dev/null || true
    check_sum "$tmp/$asset" "$tmp/SHA256SUMS" "$asset"
    mkdir -p "$tmp/unpack"
    tar -xzf "$tmp/$asset" -C "$tmp/unpack"
    dir=$(find "$tmp/unpack" -mindepth 1 -maxdepth 1 -type d | head -n 1)
    [ -n "$dir" ] && [ -f "$dir/union" ] || { echo "The archive does not contain a union binary." >&2; exit 1; }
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
  echo "Installed Union bloatless: $INSTALL_DIR/$BIN_NAME"
}

# ---------------------------------------------------------------- full: Linux
install_full_linux() {
  case "$(uname -m)" in
    x86_64|amd64) asset_arch="x86_64" ;;
    aarch64|arm64) asset_arch="aarch64" ;;
    *) echo "Unsupported architecture: $(uname -m) (need x86_64 or aarch64)." >&2; exit 1 ;;
  esac
  asset="union-full-linux-${asset_arch}.tar.gz"
  base="https://github.com/${REPO}/releases/download/${FULL_VERSION}"
  echo "Installing Union full (${asset}) from ${REPO} (${FULL_VERSION})..."
  download "${base}/${asset}" "$tmp/$asset"
  download "${base}/SHA256SUMS-full" "$tmp/SHA256SUMS-full" 2>/dev/null || true
  check_sum "$tmp/$asset" "$tmp/SHA256SUMS-full" "$asset"

  app_dir="${UNION_FULL_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/union-full}"
  rm -rf "$app_dir"
  mkdir -p "$app_dir"
  tar -xzf "$tmp/$asset" -C "$app_dir"
  [ -x "$app_dir/union" ] || { echo "The archive does not contain a union app." >&2; exit 1; }

  mkdir -p "$INSTALL_DIR"
  cat > "$INSTALL_DIR/$BIN_NAME" <<LAUNCH
#!/bin/sh
exec "$app_dir/union" "\$@"
LAUNCH
  chmod 755 "$INSTALL_DIR/$BIN_NAME"

  apps_dir="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  icons_dir="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor"
  mkdir -p "$apps_dir" "$icons_dir"
  if [ -d "$app_dir/icons/hicolor" ]; then
    cp -r "$app_dir/icons/hicolor/." "$icons_dir/"
  fi
  icon_name="union"
  [ -f "$icons_dir/512x512/apps/union.png" ] || icon_name="union"
  exec_line="Exec=$INSTALL_DIR/$BIN_NAME %u"
  case "$INSTALL_DIR/$BIN_NAME" in *[[:space:]]*) exec_line="Exec=\"$INSTALL_DIR/$BIN_NAME\" %u" ;; esac
  cat > "$apps_dir/union.desktop" <<DESK
[Desktop Entry]
Type=Application
Version=1.0
Name=Union
GenericName=Markdown vault
Comment=Plain Markdown notes, linked and local, with every feature
$exec_line
Icon=$icon_name
Terminal=false
Categories=Office;Utility;TextEditor;
Keywords=notes;markdown;vault;wiki;zettelkasten;knowledge;
MimeType=inode/directory;text/markdown;text/csv;text/html;text/plain;x-scheme-handler/union;
StartupNotify=true
StartupWMClass=union
DESK
  if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$apps_dir" >/dev/null 2>&1 || true
  fi
  if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -qtf "$icons_dir" >/dev/null 2>&1 || true
  fi
  echo "Installed Union full: $INSTALL_DIR/$BIN_NAME"
}

# ---------------------------------------------------------------- full: macOS
install_full_mac() {
  case "$(uname -m)" in
    arm64) asset_arch="arm64" ;;
    x86_64) asset_arch="x64" ;;
    *) echo "Unsupported architecture: $(uname -m)." >&2; exit 1 ;;
  esac
  asset="union-full-mac-${asset_arch}.zip"
  base="https://github.com/${REPO}/releases/download/${FULL_VERSION}"
  echo "Installing Union full (${asset}) from ${REPO} (${FULL_VERSION})..."
  download "${base}/${asset}" "$tmp/$asset"
  download "${base}/SHA256SUMS-full" "$tmp/SHA256SUMS-full" 2>/dev/null || true
  check_sum "$tmp/$asset" "$tmp/SHA256SUMS-full" "$asset"

  mkdir -p "$tmp/unpack"
  ditto -x -k "$tmp/$asset" "$tmp/unpack"
  app=$(find "$tmp/unpack" -maxdepth 2 -name '*.app' -type d | head -n 1)
  [ -n "$app" ] || { echo "The archive does not contain Union.app." >&2; exit 1; }
  if [ -w /Applications ]; then dest_root="/Applications"; else dest_root="$HOME/Applications"; fi
  mkdir -p "$dest_root"
  rm -rf "$dest_root/Union.app"
  cp -R "$app" "$dest_root/Union.app"
  # The build is not notarized, so remove the download quarantine flag.
  xattr -dr com.apple.quarantine "$dest_root/Union.app" 2>/dev/null || true
  echo "Installed Union full: $dest_root/Union.app"
  echo "Open it from Launchpad, or run: open \"$dest_root/Union.app\""
}

# ---------------------------------------------------------------- full: Windows
install_full_windows() {
  echo "Starting the Windows installer..."
  ps="${ROOT}/install.ps1"
  if [ ! -f "$ps" ]; then
    ps="$tmp/install.ps1"
    download "https://cdn.jsdelivr.net/gh/${REPO}@main/install.ps1" "$ps"
  fi
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$ps" 2>/dev/null || printf '%s' "$ps")" -Edition full -FullVersion "$FULL_VERSION" -Repo "$REPO"
  exit 0
}

if [ "$EDITION" = full ]; then
  case "$platform" in
    linux) install_full_linux ;;
    mac) install_full_mac ;;
    windows) install_full_windows ;;
  esac
else
  install_bloatless
fi

case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *) [ "$platform" = mac ] || echo "Add to PATH: export PATH=\"$INSTALL_DIR:\$PATH\"" ;;
esac
[ "$EDITION" = full ] && [ "$platform" = mac ] || echo "Run: $BIN_NAME --help"
