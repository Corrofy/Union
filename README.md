<p align="center">
  <img src="web/public/icon.svg" alt="Union icon" width="112" height="112">
</p>

<h1 align="center">Union</h1>

<p align="center"><strong>Your notes, linked and local.</strong></p>

Union opens a plain folder of Markdown files and gives you wikilinks, backlinks,
graph views, outlines, themes and plugins. Nothing is uploaded and no account is
needed.

## Two editions

| Branch / release | Edition | Platforms |
| --- | --- | --- |
| `main` / `v*` | **Bloatless**: small, fast, local notes only. No AI, browser, cloud or updater. | Linux |
| `full` / `full-v*` | **Full**: the complete original app with every feature. | Linux, macOS, Windows |

On Linux, the full edition is also one portable binary, installed the same way
as the bloatless edition.

## Install

Linux:

```sh
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | sh
```

The script asks: **1) bloatless**, **2) full**. It installs `union` to
`~/.local/bin`, then adds `union.desktop` and the icons under `~/.local/share`.

Windows (PowerShell):

```powershell
irm https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.ps1 | iex
```

## Releases

- Bloatless releases are the latest releases (`union-linux-x86_64.tar.gz`,
  `union-linux-aarch64.tar.gz`).
- Full releases are prereleases tagged `full-v*` with one Linux archive per
  architecture, one macOS zip per architecture, and one Windows installer per
  architecture.
- There are no AppImage, deb or dmg packages.

Verify downloads with `sha256sum -c SHA256SUMS`.

## Build from source

```sh
git clone https://github.com/Corrofy/Union.git
cd Union
npm ci
npm run build
npm run app:single   # Linux single-file binary at dist-app/union
npm run release      # release-stamped single-file binary
```

## License

Apache-2.0. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
