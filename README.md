<p align="center">
  <img src="web/public/icon.svg" alt="Union icon" width="112" height="112">
</p>

<h1 align="center">Union</h1>

<p align="center"><strong>Your notes, linked and local.</strong></p>

Union is a local-first Markdown vault app for Linux. It opens a plain folder of
Markdown files and gives you wikilinks, backlinks, graph views, outlines, themes,
and plugins. Nothing is uploaded and no account is needed.

## Two editions

Union comes in two editions. The installer asks which one you want.

| Edition | What it is | Platforms |
| --- | --- | --- |
| **Bloatless** | This app: small, fast, local notes only. No AI, browser, cloud or updater. | Linux |
| **Full** | The complete original app with every feature: agents, browser, terminals, all layouts. | Linux, macOS, Windows |

```bash
# The installer asks: 1) bloatless 2) full
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | sh

# Or pick one directly
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | UNION_EDITION=bloatless sh
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | UNION_EDITION=full sh
```

On Windows, use PowerShell:

```powershell
irm https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.ps1 | iex
```

## Highlights

- **Plain files on disk**: notes are Markdown files in a folder you choose.
- **Local-first**: `[[wikilinks]]`, backlinks, graph views, outlines, themes,
  and plugins.
- **Linux desktop app**: Electron + React + TypeScript, built for Linux/Wayland.
  No Windows, macOS, or iOS targets.
- **Single-file build**: `dist-app/union` is one self-extracting executable.
  No AppImage or deb package.
- **Desktop integration**: a `.desktop` entry, hicolor icons, and `install.sh`
  come with each release archive.
- **Bundled fonts**: Inter (interface), Source Serif 4 (notes),
  JetBrains Mono Nerd Font (code/terminal), and STIX Two Math (math).
- **Two layouts**: **Zen** (default) and **Research**.
- **No AI, cloud, or updater surface**: Union stores knowledge; it does not run
  AI or call home.

## Install

### Option 1: Installer script (recommended)

The installer asks whether you want the bloatless or the full edition. For the
bloatless edition it downloads the release archive, verifies its SHA-256 sum,
installs `union` to `~/.local/bin`, and adds the desktop entry and hicolor icons
under `~/.local/share`.

```bash
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | sh

# Install without the question:
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | UNION_EDITION=bloatless sh
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh | UNION_EDITION=full sh
```


Or download, review, then run:

```bash
curl -fsSL https://cdn.jsdelivr.net/gh/Corrofy/Union@main/install.sh -o install.sh
less install.sh
sh install.sh
```

If jsDelivr is unavailable, use the copy attached to the latest release:

```bash
curl -fsSL https://github.com/Corrofy/Union/releases/latest/download/install.sh -o install.sh
less install.sh
sh install.sh
```

When run from a checkout that already has `dist-app/union`, the installer uses
that local build.

Environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `UNION_EDITION` | asks | `bloatless` or `full` |
| `UNION_REPO` | `Corrofy/Union` | GitHub repository used for release downloads |
| `UNION_VERSION` | `latest` | Bloatless release tag, e.g. `v0.15.0`, or `latest` |
| `UNION_FULL_VERSION` | `full-v0.16.0` | Full release tag |
| `UNION_INSTALL_DIR` | `~/.local/bin` | Where the `union` command is installed |
| `UNION_BIN` | unset | Path to a local binary to install (skips download) |

### Option 2: Run from a checkout

Requirements: Node.js 23.6+, npm, and the Linux build libraries Electron needs
(GTK 3, NSS, libasound2, and related packages).

```bash
git clone https://github.com/Corrofy/Union.git
cd Union
npm ci
npm run build
npm run app
```

To build the single-file app:

```bash
npm run app:single
./dist-app/union
```

To add the desktop entry and icons for a local build:

```bash
./tools/linux-desktop/install.sh --binary dist-app/union
```

## Quick start

```bash
# Open the app
union

# Open or create a vault
union --vault ~/Notes

# Open a file or folder directly
union ~/Notes/Example/Guide.md

# Create/open today's daily note
union --daily

# See all options
union --help
```

On a fresh vault, Union creates three starter notes in `Example/`:

- `Example/Guide.md`
- `Example/Markdown_is_beautiful.md`
- `Example/Union.md`

## Keyboard shortcuts (defaults)

| Shortcut | Action |
| --- | --- |
| `Ctrl+\`` | Open terminal in a new tab |
| `Ctrl+1`…`Ctrl+9` | Select tab 1–9 |
| `Ctrl+Shift+B` | Toggle side panel |
| `Ctrl+E` | Cycle Reading → Writing → Source preview |

Shortcuts are rebindable.

## Build outputs

```bash
npm run build        # TypeScript check + web UI bundle (web/dist)
npm run app          # run the Electron app from a checkout
npm run app:build    # unpacked Linux app in dist-app/linux-unpacked (or linux-arm64-unpacked on aarch64)
npm run app:single   # unpacked app + single-file dist-app/union
npm run release      # release-stamped single file dist-app/union
```

Outputs:

- `web/dist/` — the web UI assets the Electron window loads.
- `dist-app/linux-unpacked/union` — unpacked Electron app (or `dist-app/linux-arm64-unpacked/union` on aarch64).
- `dist-app/union` — one self-extracting Linux executable to share.

The Electron app starts `server.ts` as a local sidecar, so all plugins and vault
features keep working.

## Data and privacy

- Notes live in the vault folder you choose.
- Vault preferences live in `.union/` inside the vault.
- Machine-local config, data, state, and cache live outside the vault in
  `~/.config/union/`, `~/.local/share/union/`, `~/.local/state/union/`, and
  `~/.cache/union/`.
- No cloud sync, AI, updater, or MCP runtime services are included.

## Development

```bash
npm ci
npm run build
npm run check
npm test
npm run verify -- --all
```

Useful docs:

| File | Purpose |
| --- | --- |
| `AGENT.md` | Rules for contributors working in this repo |
| `CONTRIBUTING.md` | Setup and contribution workflow |
| `PROGRESS.md` | Chronological change log |
| `PERFORMANCE.md` | Size/startup measurements |
| `SECURITY.md` | Security reporting notes |

## Releases

Pushing a `v*` tag builds the `union` app on GitHub Actions for Linux x86_64 and
aarch64 and attaches the archives with a `SHA256SUMS` file. A tag with a hyphen
(`v0.15.0-rc1`) is published as a prerelease.

Each archive holds:

- `union` — the single-file app
- `install.sh` — installs the desktop entry and hicolor icons
- `union.desktop` — the desktop menu entry
- `icons/hicolor/` — PNG icons from 16 px to 512 px, plus a scalable SVG
- `README.md`, `LICENSE`, `NOTICE`

Each release carries every archive twice: once named for its tag, and once
under a name with no version in it, which always points to the newest release:

- `https://github.com/Corrofy/Union/releases/latest/download/union-linux-x86_64.tar.gz`
- `https://github.com/Corrofy/Union/releases/latest/download/union-linux-aarch64.tar.gz`

Unpack an archive and run `./install.sh`, or run `./union /path/to/vault`.
There is no AppImage or deb package.

The full edition is published as prereleases under `full-v*` tags with
`union-full-*` assets for Linux, macOS and Windows. The installer in every
release can install either edition.

Verify a download:

```bash
sha256sum -c --ignore-missing SHA256SUMS
gh attestation verify <archive> --repo Corrofy/Union
```

When a release carries `SHA256SUMS.asc`, check the GPG signature:

```bash
gpg --verify SHA256SUMS.asc SHA256SUMS
```

Without the `GPG_SIGNING_KEY` repository secret, the release notes say the
checksums are not GPG-signed.

## Publishing checklist (maintainers)

Before pushing to GitHub:

- [ ] Run `npm run verify -- --all` on the exact commit to publish.
- [ ] Confirm no secrets are tracked (`.env`, keys, tokens, local config).
- [ ] Confirm build artifacts are not committed (`dist-app/`, `web/dist/`,
      caches, `node_modules/`).
- [ ] Make sure `package.json`'s version matches the tag you will push.
- [ ] Push a `v*` tag so the Release workflow builds and uploads the archives,
      `SHA256SUMS`, and build provenance attestations.

## License

Apache-2.0. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
