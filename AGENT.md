# AGENT.md — working rules for Union

This file is the contract for anyone changing this checkout. Read it before
editing; append a short note to `PROGRESS.md` when a round is done.

## What this project is

Union is a personal, local-first Markdown vault app (Electron + React +
TypeScript, Apache-2.0). It is:

- a genuinely fast Markdown viewer/editor over plain files (`[[wikilinks]]`,
  backlinks, graph, folders, plugins);
- a place to **store knowledge, not run AI** — no agent, chat, MCP, cloud,
  updater or runtime network feature is part of the app;
- Linux/Wayland only, shipped as one executable at `dist-app/union` with no
  AppImage;
- bundled with its fonts. Inter is the interface font, Source Serif 4 renders
  notes, JetBrains Mono Nerd Font renders code and terminals, STIX Two Math
  renders math;

There is one checkout in your working copy. No Rust prototype, extra
worktrees or task branches are part of this work.

## Hard rules

1. **Linux only.** Do not add Windows, macOS or iOS targets, assets or code.
2. **One file to share.** Keep `dist-app/union` as the deliverable; do not
   re-enable AppImage or deb targets.
3. **No runtime network.** Do not bring back an updater, cloud relay, MCP
   listener, AI service, model config or plugin-directory fetch.
4. **Speed is a feature.** Measure startup time, bundle size and RSS before
   and after changes. Prefer removing code over adding dependencies.
5. **No AI features.** Do not add AI chat, agents, assistants, transcription,
   model configuration or generated content to the app or its plugins.
6. **No compatibility shims.** Migrate callers and data, then delete the old
   API in the same change.
7. **Verify.** End a round with `npm run build` and `npm run check` passing,
   plus the tests and QA the branch reaches (`npm run verify`).

## Internal names that stay

The app's own identifiers are not branding to rename:

- `union.*` localStorage keys and IPC channels
- the `.union/` vault config folder
- the `@union` TypeScript import alias
- the `union://` URL scheme
- `X-Union-*` HTTP headers
- `UNION_*` environment variables
- bundle marker `"union": "bundle"`

## Build and verification

```bash
cd /path/to/union
npm ci                 # only when dependencies change
npm run build          # web bundle -> web/dist
npm run check
npm run app:single     # unpacked app + dist-app/union
npm run verify         # what this branch reaches
```

Track results in `PROGRESS.md`, plans in `ROADMAP.md`, and performance in
`PERFORMANCE.md`.

## Style

- Keep changes focused; one concern per round.
- Prefer editing existing registration points over inventing new frameworks.
- Write down *why* a decision was made, not only what changed.
