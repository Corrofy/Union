<p align="center">
  <img src="web/public/icon.svg" alt="Union icon" width="112" height="112">
</p>

<h1 align="center">Union</h1>

<p align="center"><strong>Your notes, linked and local.</strong></p>

Union is a local-first Markdown vault app. It opens a plain folder of Markdown
files and gives you wikilinks, backlinks, graph views, outlines, themes,
terminals, a browser and plugins. Nothing is uploaded and no account is needed.

This is the **full edition**: the complete original app, with every feature
kept. There is also a **bloatless edition** for Linux: the same vault, small and
fast, with no AI, browser, cloud or updater.

## Two editions

| Edition | What it is | Platforms |
| --- | --- | --- |
| **Bloatless** | Small, fast, local notes only. No AI, browser, cloud or updater. | Linux |
| **Full** | The complete app: everything included. | Linux, macOS, Windows |

The installer asks which edition you want. You can also pick one in advance:

```bash
# Let the installer ask
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | sh

# Or choose directly
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | UNION_EDITION=full sh
sh install.sh --edition full
```

On Windows, use PowerShell:

```powershell
irm https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.ps1 | iex
```

If jsDelivr is unavailable, use the release copy:

```bash
curl -fsSL https://github.com/Corrofy/Union/releases/download/full-v0.16.0/install.sh -o install.sh
less install.sh
sh install.sh --edition full
```

The installer puts `union` in `~/.local/bin` on Linux, adds a desktop entry and
icons, and installs `Union.app` to `/Applications` on macOS or runs the Windows
installer on Windows. Each download is checked against `SHA256SUMS-full`.

## What is in the full edition

- **Plain files, no database.** Notes are Markdown files in a folder you choose.
  Open the vault in another editor, grep it, sync it, or keep it in git.
- **Obsidian-style vault.** `[[wikilinks]]`, backlinks, graph views, outlines,
  properties, templates, daily notes and hot-reloadable plugins.
- **Four layouts.** Standard, Research, Browser and **Zen** (the default).
- **Terminals and agents.** Built-in terminals, Claude Code, Codex and other
  agents work on the vault through the `vau` CLI and MCP.
- **A full browser layout.** Tabs, spaces, containers, extensions and notes
  beside the page.
- **Bundled fonts.** Inter (interface), Source Serif 4 (notes), JetBrains Mono
  Nerd Font (code and terminal) and STIX Two Math (math).
- **Starter guide.** A new vault opens Zen with its guide at `Example/Guide.md`.

## Data and privacy

- Notes live in the vault folder you choose.
- Vault preferences live in `.union/` inside the vault.
- Machine-local data lives in `~/.config/union/` on Linux,
  `~/Library/Application Support/union/` on macOS and
  `%APPDATA%\union\` on Windows.
- No account is needed. The app works offline.

## Run from source

Requirements: Node.js 23.6 or later, npm, and the build tools Electron needs on
your platform.

```bash
git clone https://github.com/Corrofy/Union.git
cd Union
git checkout full
npm ci
npm run build
npm run app
```

Build desktop packages:

```bash
npm run release:linux   # AppImage and .deb
npm run release         # macOS .dmg and .zip
npm run release:win     # Windows installer
```

Run the server without Electron:

```bash
UNION_VAULT=~/Notes npm start   # http://127.0.0.1:8793
```

The CLI is `vau` (`./bin/vau --help`).

## Releases

Pushing a `full-v*` tag (for example `full-v0.16.0`) builds the full edition on
GitHub Actions for Linux x86_64 and arm64, macOS Intel and Apple Silicon, and
Windows x64 and arm64. Assets use stable names:

- `union-full-linux-x86_64.tar.gz`, `.AppImage`, `.deb`
- `union-full-linux-aarch64.tar.gz`, `.AppImage`, `.deb`
- `union-full-mac-x64.zip`, `.dmg`
- `union-full-mac-arm64.zip`, `.dmg`
- `union-full-win-x64.exe`, `union-full-win-arm64.exe`

Full releases are marked prerelease, so the bloatless edition stays the
repository's latest release. The macOS and Windows builds are not signed, so
the system may ask for confirmation on first launch.

Verify a download:

```bash
sha256sum -c --ignore-missing SHA256SUMS-full
gh attestation verify union-full-linux-x86_64.tar.gz --repo Corrofy/Union
```

## License

Apache-2.0. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE). Union Full is a
renamed fork of the original Vaultite project; the original copyright and
third-party notices are kept unchanged in `LICENSE` and `NOTICE`.
