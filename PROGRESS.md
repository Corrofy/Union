# PROGRESS.md — chronological change log

## Live status (updated as work lands)

- **Done:** Electron is the only implementation; the Rust prototype is retired.
- **Done:** Linux/Wayland only. Mac, iOS and Windows builds, helpers and assets
  are gone; there is one checkout and one app identity, Union.
- **Done:** AI, agents, chat, companion, cloud, updater and plugin-directory
  surfaces are gone. Local plugin and bundle import stay.
- **Done:** `.union` is the settings folder; a new vault holds exactly three
  example notes in `Example/` and nothing else of the user's.
- **Done:** PDFs are continuous pages with no toolbar; the document-compiler
  split view is gone and zooming is smooth.
- **Done:** Zen is the default layout: the file, a sidebar icon and a search
  field; Research is unchanged. The editor's current mode shows in the status
  bar and at the top of the file.
- **Done:** Terminal buttons are gone; `Ctrl+\`` opens a shell in a new tab in
  the vault on this machine. Shortcuts, CLI flags, bundled fonts and the
  generated guide are in place; the guide's tables come from their definitions
  and it lives in `Example/Guide.md`.
- **In progress:** final type check, build, QA and single-file packaging.

Watch live with: `tail -f /home/mb41/Projects/Union/PROGRESS.md`

Date format: YYYY-MM-DD. Newest entries at the bottom.

## 2026-11-23 — Phase 0: Rust prototype (completed, then retired)

Built Union v0.1 as a native Rust app at the repository root using
`eframe`/`egui` + pinned `craft-*` crates:

- themes, vault picker, file tree, tabs, raw Markdown editor,
  wikilink parsing/navigation, backlinks, outline, quick search,
  command palette, status bar, `--vault` and `--screenshot` CLI.
- fixed Open-button hit targets, folder-row click targets, wikilink hitboxes.
- replaced broken SVG icons with a bundled Phosphor font.
- extracted layout math into `compute_layout()` and added 4 resize tests.
- added live Markdown preview via `pulldown-cmark` 0.13 + native egui renderer.
- gates: `cargo test` 17/17, `cargo build --release`, 0.84 s screenshot run,
  25 MB binary.

**Decision:** the user removed the Rust-only constraints. The prototype is
retained as historical reference only; no further work will happen there.

## 2026-11-23 — Phase 1: Electron pivot

Researched both alternatives before pivoting:

- **Velotype v0.7.8** — native Rust + GPUI, Apache-2.0, ~75k LOC, Wayland
  capable, good live Markdown, but no tabs/wikilinks/palette upstream and
  Chromium-dependent PDF export. Rejected as a base.
- **Union v0.15.0** — Electron 45 / React 19 / TypeScript, Apache-2.0.
  Near 1:1 Obsidian feature set (wikilinks, backlinks, graph, plugins).
  Measured AppImage: 201 MiB; unpacked 550 MiB; Chromium ELF 224 MiB;
  `node_modules` 239 MiB; removable OS-specific files ~1 MB (0.2%).
  Slimming it is pointless; **forking it** is the fast path. Rejected slimming,
  accepted forking.

### Actions taken

1. Cloned Union v0.15.0 source into `union-electron/` on branch
   `union` (later moved to `union/` per user request).
2. `npm ci` — 902 packages installed, 13 moderate audit findings (not fixed
   yet; upstream issue).
3. `npm run build` — web bundle succeeded, 23 MB output in `web/dist`.
4. `npm run smoke` — skipped (no Chrome in this environment; not a failure).
5. Rebranded build metadata in `package.json`:
   - name `union` → `union`, productName → `Union`, appId →
     `app.union.desktop`, executableName → `union`, desktopName →
     `union.desktop`, StartupWMClass → `union`.
   - removed the update publish feed.
   - Linux synopsis/description and all macOS/Windows strings rewritten.
6. Rebranded `electron/source.cjs` (app.union.main / Union Main / union),
   `electron/shell/boot.mjs` and `vau.mjs` fallback names.
7. Replaced the logo: new `web/public/icon.svg` using the ∪ set-union glyph,
   regenerated `icon-512.png`, `icon-256.png`, `apple-touch-icon.png` with
   `rsvg-convert`.
8. Created tracking docs: `AGENT.md`, `PROGRESS.md`, `ROADMAP.md` and
   `PERFORMANCE.md`.
9. Moved the whole fork from `union-electron/` into `union/`.

### Known remaining work (since resolved)

- User-visible strings were rebranded to Union in the next round.
- The Linux target now builds an unpacked directory and a tar.gz; there is no AppImage.
- The generated guide moved into `Example/Guide.md` with the other two example notes.
- Performance stripping and a baseline test run landed in later phases.

## 2026-11-23 — Phase 1 continued: folder move and UI rebrand

- Moved the project from `/home/mb41/Projects/Craft-Anything/union-electron`
  to **`/home/mb41/Projects/Union`** at the user's request.
- Replaced all user-visible strings with "Union" in `web/index.html`,
  `web/offline.html`, `web/phone.html`, `web/onboarding.html`,
  `web/public/manifest.webmanifest`, 37 files under `web/src/`, and the main
  Electron UI files (`menu.ts`, `setupwin.ts`, `player.ts`, `main.ts`,
  `remotewin.ts`, `updates.ts`). Functional identifiers were protected:
  `X-Union-*` headers, `github.com/Union`, `Union/plugins`,
  `Union/union`, `union.*` keys, `.union/`, `@union`,
  `union://`, and `UNION_*` env vars are untouched.
- `npm run build` re-verified after rebranding: passes in 2.61 s.
- Updated all tracking docs to use the final `/home/mb41/Projects/Union` path.

## 2026-11-23 — Phase 2: Linux binary and offline app

### Packaging — no AppImage

- `package.json` Linux target changed from `["AppImage", "deb"]` to
  `["dir", "tar.gz"]`. Removed the `appImage` and `deb` artifact config blocks.
- Added `!**/node_modules/node-pty/prebuilds/{win32,darwin,linux-arm64}/**` to
  `build.files` (non-Linux node-pty prebuilds).
- Added `union-launcher.sh`, a small launcher for
  `dist-app/linux-unpacked/union`.
- `npm run app:build` succeeds. Output:
  - `dist-app/linux-unpacked/union` — 225 MB ELF, 674 MB unpacked dir.
  - `npx electron-builder --linux -c electron/source.cjs --publish never`
    additionally produces `dist-app/union-0.15.0.tar.gz` — 231 MB.
  - No AppImage is produced by any supported build path.
- Launch test with the oracle vault works on Wayland (`--ozone-platform=wayland`
  confirmed in process args). No AppArmor/AppImage warning appears.

### Offline runtime

- `electron/updates.ts`: `updatable()` now always returns `false`;
  `scheduleUpdates()` is a no-op; `lookNow()` returns a static offline status.
  Removed now-dead `LOOK_EVERY`, `moveUnindexed`, and `storeRun` declarations.
- `core/pluginindex.ts`: `DEFAULT_INDEX = "offline"`; `get()` short-circuits
  to an empty offline index, so no `raw.githubusercontent.com` fetch.
- `package.json`: update `publish` feed removed (empty array).
- `npm run build` and `npm run check` pass after all offline edits.

### Performance flags

- `electron/main.ts`: added a Linux-only block that sets
  `ozone-platform-hint=auto`, `disable-dev-shm-usage`,
  `renderer-process-limit=4`, three `disable-background-*` responsiveness
  flags, and eight Chromium background-network/no-first-run flags.
  No `--no-sandbox`, no `--single-process`, no forced GPU disable.

### PDF viewer refinement

- The document-compiler split view was removed: its source pane had no syntax
  colour and its PDF was glitchy. Union keeps one pages-only PDF viewer.
- Zooming now keeps the same page and position instead of jumping between
  scales, and `Ctrl+0` resets to fit-to-width.

### Measured results

| Metric | Value |
|---|---:|
| Web bundle build | 2.11–2.40 s |
| Unpacked Linux app (after AI removal) | 594 MB |
| Main ELF | 225 MB |
| tar.gz archive (after AI removal) | 200 MB |
| Launcher launch (Wayland) | works; no AppImage warning |
| Main-process RSS (6 s in) | ~253 MB |
| Server-process RSS | ~199 MB |
| GPU-process RSS | ~211 MB |

## 2026-11-23 — Phase 5: AI-free modes, Zed-like terminal, final binary

### Removed AI and its choices

- Deleted 21 AI/agent plugin folders, including Provenance (the source of the
  "Unlabeled" choice), plus MCP, companion, cloud sessions, screen, dictation,
  voice, inbox, and their eval/test harnesses.
- Removed the AI core ops, AI settings page and switch, welcome-flow AI page,
  agent session/usage UI, "Copy for an agent" bundle action, screen overlay
  entry point, AI helper builds, and the `@anthropic-ai/claude-agent-sdk`
  dependency and build exclusions.
- `web/src/core/ai.ts` now contains inert no-ops only; no panel, model call or
  agent can be started from the app. Internal `union.*` identifiers remain
  untouched for vault compatibility.

### Two modes only

- Deleted `bundles/standard/` and `bundles/browser/`; only `bundles/zen/` and
  `bundles/research/` remain. `DEFAULT_BUNDLE = "zen"`.
- Removed "Back to Standard" command, help text and layout drawings; updated
  starter notes and settings search to say Zen or Research.

### Terminal, Zed-like (superseded in Phase 6)

- Defaults then: bar cursor (blinking), 10,000 lines of scrollback, default
  login shell, no remote terminal access, no other tailnet users.
- Stripped agent prompts, instructions view and agent commands from terminal
  UI. Theme files were not touched. The Zed-like cursor/allowUsers changes were
  reverted in Phase 6; the AI UI removal remains.

### Verification

- `npm run build`: pass. `npm run check`: pass (63 plugins, all ops checked).
- `npm run app:single`: pass. `dist-app/union` ~207 MB (was 239 MB); unpacks
  once to `${XDG_CACHE_HOME:-$HOME/.cache}/union`, then launches normally.
- `electron-builder --linux tar.gz`: pass, `union-0.15.0.tar.gz` 200 MB.
- Launch test: unpacked and ran the single file on Wayland; app stayed up
  (needed `--disable-gpu` in this headless/guest environment).

## 2026-11-23 — Phase 6: minimal Zen default, Obsidian keys, self-contained file

### Defaults from the open vault

- Zen is now the minimal new-vault default: files in the left sidebar, nothing
  on the right, dark Tokyo Night, pinned starter page, no tab bar. Research's
  layout is unchanged.
- Personal look defaults (theme/scheme/animation/translucency) live in
  `core/look.ts`, where bundles leave them; Zen's layout config is sanitized of
  AI status items and vault-local plugins.
- Removed the remaining visible AI choices and first-run call: the first-run
  `ai.set` op, AI words in Welcome/settings search, the menu's Origin and
  "New Claude Code session" items, and dangling provenance/token status items.
  Themes were not touched.

### Hotkeys and terminal

- Added `hotkeys.json` to both bundles: Obsidian-style keys for core commands,
  `Ctrl+\`` to open a terminal and `Ctrl+W` to close the active tab.
- `Ctrl+W` inside a terminal now reaches the app's close-tab command instead of
  typing `^W` into the shell.
- Reverted terminal settings to upstream values: block cursor and no explicit
  empty `allowUsers` list. Agent/AI terminal UI stays removed.

### Shipping

- `dist-app/union` contains the full Electron runtime and app files; no extra
  Electron install is needed. It extracts once to `${XDG_CACHE_HOME:-$HOME/.cache}/union`
  and then execs the bundled binary. OS glibc/GTK/NSS still come from Linux.
- Verified the extracted file has `union`, Electron's Chromium resources
  and the updated Zen/Research hotkeys. Copied the same binary to
  `/home/mb41/Desktop/union` (matching SHA-256).
- `npm run check`, `npx tsc --noEmit`, `npm run build`, `npm run app:single`
  and the Linux tar.gz build all pass.

## 2026-12-04 — Release publishing matches the installer

### Problem

`install.sh` downloaded `union-linux-x64` / `union-linux-arm64`, but the
Release workflow only uploaded `*.tar.gz`, and the fork had no GitHub release
at all. Running the installer therefore always ended at a 404, and the README
pointed users at release assets that were never created.

### Fix

- `npm run release` now builds the release-stamped single file `dist-app/union`
  (the deliverable in `AGENT.md`), not a tarball.
- The Release workflow names the file for its architecture
  (`union-linux-x64`, `union-linux-arm64`), writes `SHA256SUMS`, and uploads
  those three assets. Both stable and nightly releases use the same names.
- `install.sh` checks the downloaded file against `SHA256SUMS` when the release
  publishes one, and its help text now names the real default repo.
- README and CONTRIBUTING describe the single-file assets and how to publish
  them; the handbook no longer promises a tarball from the release flow.
- Restored `bin/vau`, which the fork commit deleted with the Windows shims even
  though `package.json`, `electron/shell/vau.mjs`, `core/update/sites.ts` and
  the setup tests still use it. Its compile cache is now `~/.cache/union`.
- Restored the files the fork commit deleted but that still ship and are imported:
  `core/coreops/secret.ts` (imported by `core/coreops.ts`), `electron/browser/pagesecrets.ts`
  (imported by `electron/browser/userlogins.ts`) and `plugins/core/web-viewer/secretkeeper.ts`
  (imported by `plugins/core/web-viewer/index.tsx`, alias `@vaultite` → `@union`).
  `npm run build` and `npm run check` now pass.

### Note

The fork's GitHub Actions had never run (0 workflow runs), so no release
existed. Enable Actions and push a `v*` tag (or upload the files manually) to
make the installer work.
