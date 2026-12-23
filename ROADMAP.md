# ROADMAP.md — where Union stands

## Guiding principle

Ship a small, fast, offline Obsidian-compatible Markdown vault. No AI
components and no document compiler in the app. Never trade away offline
operation or startup speed for feature checkboxes.

## Done

- Rebranded to Union and removed every Mac, iOS and Windows target, helper and
  asset. There is one checkout and one Linux app.
- A new vault holds three example notes in `Example/`; preferences go in
  `.union`, and runtime state stays with the app, never in the vault.
- Removed AI chat, agents, companion, cloud, MCP, screen, dictation, voice and
  plugin-directory features, their settings and their tests. No runtime network
  feature or updater remains.
- PDFs are pages only: fit to width, continuous scroll, Ctrl+wheel and
  Ctrl+plus/minus zoom, Ctrl+0 reset, no toolbar or side panel.
- PDFs open in a smooth pages-only viewer; the document-compiler split view was
  removed because its zoom and pages were not reliable.
- Shortcuts work from the first launch and stay rebindable: `Ctrl+\`` terminal,
  `Ctrl+1`…`Ctrl+9` tabs, `Ctrl+Shift+B` side panel, `Ctrl+E` editor mode.
- The desktop app parses its own flags: `--help`, `--version`, paths, `--vault`,
  `--new`, `--daily`, `--search`, `--no-restore`, `--config`, `--verbose`.
- Fonts ship in the app: Source Serif 4, JetBrains Mono Nerd Font and STIX Two
  Math, with a 17px, 1.6-line, roughly 70-character reading width.
- The generated guide lives in `Example/Guide.md`; its shortcut and flag tables
  come from the app's own definitions, with sections for graph view and canvas.
- `npm run app:single` produces `dist-app/union`, one self-extracting Linux
  file. AppImage and deb targets are off.

## Still worth doing

- Instrument "time to editable note" and record cold and warm starts in
  `PERFORMANCE.md`.
- Keep trimming unused bundles and duplicate native binaries as the graph
  changes, without dropping note, link or graph behavior.
- Add a smoke test that types in a vault, follows a wikilink and measures
  startup.
- Keep the Obsidian-compatible vault surface checked against real vaults.

## Non-goals

- Windows, macOS and iOS builds.
- AppImage packaging, auto-update and cloud sync.
- Runtime AI, MCP, telemetry or model downloads.
- A PDF editor or a document compiler inside the app.
