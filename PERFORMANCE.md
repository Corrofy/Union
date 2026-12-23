# PERFORMANCE.md — speed targets and measurements

## Why this file exists

The user's overriding requirement for Union is a **fast, actually fast**
Markdown viewer. Every performance change must be measured, not guessed.

## Baseline (upstream Union v0.15.0, measured 2026-11-23)

| Metric | Value |
|---|---:|
| AppImage file | 201.4 MiB |
| Extracted squashfs | 550.3 MiB |
| Main `union` ELF (Chromium + Node + V8) | 224.1 MiB |
| `resources/app/node_modules` | 239.3 MiB |
| `resources/app/web` | 20.9 MiB |
| `resources/app/plugins` | 8.3 MiB |
| Removable mac/win prebuilds | ~1.0–1.3 MiB (0.2%) |
| Cold start | second-scale (Electron multi-process boot) |
| Runtime RSS | hundreds of MB (typical Electron editor) |

Other notable bundled payload: `icudtl.dat` 10.8 MB, `resources.pak` 13.6 MB,
`libvk_swiftshader.so` 4.6 MB, `libffmpeg.so` 2.8 MB, V8 snapshots ~1.1 MB.
Locales are already reduced to `en-US.pak` only.

## Targets

| Metric | Target |
|---|---:|
| Unpacked Linux app | < 300 MiB |
| Cold start to editable note | < 1.5 s |
| Warm start | < 0.8 s |
| Idle RSS | < 300 MB |
| Runtime network calls | 0 |

Targets are aspirational until measured. Adjust with evidence.

## Strategies (ordered by expected payoff)

1. **Keep runtime network calls at zero** — no updater, cloud relay, AI chat,
   plugin directory or share/companion services. Correctness first.
2. **Strip heavy bundles** — maplibre, pptx renderer, Ghostty WASM, large
   diagram/chart libraries, model downloads (the unused Excalidraw and noVNC
   packages are already gone).
3. **Prune production dependencies** — duplicate GNU/musl binaries, source
   maps, dev-only packages, unused native addons.
4. **Packaging** — unpacked directory instead of AppImage removes squashfs
   overhead; `asar` can reduce file count.
5. **Electron flags** — tune BrowserWindow and Chromium switches on Wayland;
   avoid forced software rendering unless required.
6. **Editor path** — keep CodeMirror lazy-loaded; do not render plugins that
   are not in use.

## Measurement procedure

```bash
cd /home/mb41/Projects/Union
npm run build
# cold start: drop caches if possible, then launch with a sample vault
TIMEFORMAT='cold: %3R s'; time ./dist-app/linux-unpacked/union --vault ../tests/obsidian-oracle/vault
# size
du -sh dist-app/linux-unpacked
# RSS: sample with `ps -o rss= -p <pid>` after opening a note
```

Record results here with the commit/state description.

## Measurements taken so far (2026-11-23, first Union Linux build)

| Metric | Value |
|---|---:|
| Web bundle build | 2.11–2.40 s |
| Unpacked Linux app | 674 MB |
| Main ELF (`union`) | 225 MB |
| tar.gz archive | 231 MB |
| Upstream AppImage (for reference) | 201 MB |
| Main-process RSS (6 s after launch) | ~253 MB |
| Server-process RSS | ~199 MB |
| GPU-process RSS | ~211 MB |
| Network-service RSS | ~111 MB |
| Wayland backend | native (`--ozone-platform=wayland` observed) |

Notes:
- End-to-end "time to editable note" is not yet instrumented; a `timeout`-based
  run only shows that the app stays alive, not readiness.
- The unpacked app is larger than the old AppImage because `asar: false`
  leaves files uncompressed. The tarball is comparable in size.
- Remaining RSS/size work: strip heavy plugins (maps, pptx, share, companion),
  prune duplicate/musl binaries, and consider `asar` once paths are verified.

## Measurement update (2026-11-29, after removing unused packages)

| Metric | Before | After |
|---|---:|---:|
| Unpacked Linux app | 594 MB | 566 MB |
| Self-extracting single file (`dist-app/union`) | — | 199.6 MB |
| Web bundle build | 2.05 s | 2.41 s |

The Electron download needed by `npm run app:build` failed with `ECONNRESET`
here, so the packaged tree was refreshed in place from the current source and
the single file was built from it. The size drop comes from dropping the unused
`@excalidraw/excalidraw` and `@novnc/novnc` packages (about 31 MB unpacked,
including their nested copies of mermaid and Katex). A cold-start measurement
still needs a display and an instrumented "note is editable" signal.
