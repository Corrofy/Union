<p align="center">
  <img src="web/public/icon.svg" alt="Union icon" width="112" height="112">
</p>

<h1 align="center">Union</h1>

<p align="center"><strong>Your notes, linked and local.</strong></p>

Union opens a plain folder of Markdown files and gives you wikilinks, backlinks,
graph views, outlines, themes, terminals, a browser and plugins. Nothing is
uploaded and no account is needed.

This is the **full edition**: the complete original app, renamed to Union, with
the same fonts and minimal PDF viewer as the bloatless edition. Zen is the
default layout and the starter guide is at `Example/Guide.md`.

## Two editions

| Branch / release | Edition | Platforms |
| --- | --- | --- |
| `main` / `v*` | **Bloatless**: small, fast, local notes only. No AI, browser, cloud or updater. | Linux |
| `full` / `full-v*` | **Full**: the complete original app with every feature. | Linux, macOS, Windows |

## Install

Linux:

```sh
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | sh
```

The script asks: **1) bloatless**, **2) full**. Both editions install one
portable `union` binary to `~/.local/bin`, then add `union.desktop` and the
icons under `~/.local/share`. On macOS the same script installs `Union.app`.

Windows (PowerShell):

```powershell
irm https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.ps1 | iex
```

Full releases are prereleases tagged `full-v*`. Each release has one file per
platform and architecture:

- `union-full-linux-x86_64.tar.gz`, `union-full-linux-aarch64.tar.gz`
- `union-full-mac-arm64.zip`, `union-full-mac-x64.zip`
- `union-full-win-x64.exe`, `union-full-win-arm64.exe`

There are no AppImage, deb or dmg packages. Verify downloads with
`sha256sum -c --ignore-missing SHA256SUMS-full`.

## AUR

The PKGBUILD in `packaging/aur` installs the full Linux single-file binary from
the `full-v*` release:

```sh
cd packaging/aur
makepkg -s
```

## Run from source

Requirements: Node.js 23.6 or later, npm, and the build tools Electron needs on
your platform.

```sh
git clone https://github.com/Corrofy/Union.git
cd Union
git checkout full
npm ci
npm run build
npm run app
```

Build the Linux portable binary:

```sh
npm run release:linux   # dist-app/union, one self-extracting executable
```

## License

Apache-2.0. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE). Union Full is a
renamed fork of the original Vaultite project; the original copyright and
third-party notices are kept unchanged in `LICENSE` and `NOTICE`.
