# Contributing

Thanks for helping. Union is small on purpose: a core that indexes files and loads plugins, and everything else as
plugins. Read [CLAUDE.md](CLAUDE.md) and the `CLAUDE.md` of each folder you touch before a change: they hold the rules
that keep it simple (written for AI agents, and they work for people too).

## Setup

```sh
npm ci
npm run prepare    # its git hooks (.npmrc runs no scripts at install)
npm run build
node bin/vau sandbox /tmp/union-dev    # the sample vault, dated as of today (examples/vault + core/sandbox.ts)
UNION_VAULT=/tmp/union-dev UNION_LOCAL=/tmp/union-local PORT=8799 npm start
```

Run against a copy of a vault: the server writes into the vault it serves. Needs Node.js 23.6 or later (the server runs
TypeScript directly) and, for the QA scripts, Playwright's Chromium (`npx playwright-core install chromium`).

- Desktop app: `npm run app` (`-- --vault <path>` opens one), `npm run app:build` for an unpacked Linux directory
  (`./union-launcher.sh` runs it), `npm run app:single` for one self-contained file, and `npm run app:install` to
  install this checkout for your user. The app has no self-update: rebuild and install again to pick up a change.
  Electron picks Wayland automatically when the session is Wayland (`ozone-platform-hint=auto` in `electron/main.ts`).
  On Ubuntu 24.04+, `npm run app` needs an AppArmor profile for `node_modules/electron/dist/electron` allowing `userns`
  (Chromium's sandbox); `app:install` prints the one for its own copy.
- `npm run release` (also `release:linux`) builds the release-stamped single file, `dist-app/union`, for its
  architecture, with publishing off: node-pty is compiled there. The Release workflow packages it as
  `union-<tag>-<target>.tar.gz` and a stable `union-linux-x86_64.tar.gz` / `union-linux-aarch64.tar.gz` alongside
  `union.desktop`, icons, and `install.sh` from `resources/linux` and `tools/linux-desktop`. A change reaches a user
  by rebuilding the single file or publishing a new tag.
- CI (`.github/workflows/ci.yml`) builds and tests every push to main and every pull request on Ubuntu. There is no
  update feed or nightly release.
- `vau service install --vault <folder>` keeps the server running with a systemd user unit.
- A guard outside a service's server (a script restarting a hung one): `GET /api/health` from this machine answers
  `{ ok, ready, phase, pid, startedAt, readyAt, commit }` (times in ms) as soon as the server listens, ready or not,
  without reading the vault. Before restarting one, send its pid SIGUSR2 and give it 10 s: it writes a diagnostic report
  into `<UNION_LOCAL>/reports` (the last 20 kept) once its main thread turns. A service's own watchdog
  (`core/watchdog.ts`) kills a main thread stalled 30 s (2 min while starting) or a start not ready in 20 min, with a
  report of it first: a guard waits longer than that.

| Variable | Default | What it is |
| --- | --- | --- |
| `UNION_VAULT` | `data/vault` | The vault folder served |
| `PORT` / `HOST` | `8793` / `127.0.0.1` | Where the server listens |
| `UNION_LOCAL` | `data/` | This machine's own files, never in the vault: secrets (`config.json`), caches, file history |
| `UNION_URL` | `http://127.0.0.1:8793` | Where `vau` finds the server |

## Before you send a change

All four must pass:

```sh
npm run build       # types (tsc -b, backend and frontend) and the web app
npm run check       # the plugin rules, blocks, ops, bundles and skills (tools/check_plugins.ts)
npm test            # every suite at once (tools/test.ts): the browser-free web modules, the backend on a throwaway
                    # vault and the rest; `npm test -- test_vault` runs one, `node tools/test_vault.ts <area>` some areas
npm run smoke       # the build starts: Chrome, desktop and a narrow window, no page error, and opening a vault of your own
                    # changes none of its files (web/qa/boot.mjs, its own servers)
```

`npm run verify` runs what this branch's changes need (build, check, the vault test's areas and the QA scripts that
name the changed files, the web test and smoke when web/ changed) and times each; `npm run verify -- --all` runs all four.
A QA script is picked when its comments name a changed file (its whole path; a web/src one may drop `web/src/`); a
built-in plugin's file that no script names picks the scripts naming that plugin's folder itself. So a script's header
names the files it exercises.

UI changes: the scripts in `web/qa/` drive the app in Chromium at desktop and phone sizes (`node web/qa/layout.mjs
http://127.0.0.1:8799`). Many write to the vault, so run them only against a throwaway server; each one's header says
what it covers and whether it writes. `npm run qa` runs them all, each on a sandbox and server of its own
(`npm run qa -- sheets links` runs some, `--repeat 3` finds flaky ones, `--lint` finds selectors nothing draws); each
result says its setup, script and slot-wait time. The
desktop ones (`desktop.mjs`, `webviewer.mjs`, `weblogins.mjs`, `media-desktop.mjs`) run the Electron app quietly
(`UNION_QUIET`: its windows transparent, click-through and never focused); `SHOW=1` shows the window.

The web demo (the app and its server in the browser, on the sample vault: `web/demo/CLAUDE.md`): `npm run build:demo`
builds it into `web/dist-demo/`, static files for any host and path; `node web/qa/demo.mjs` checks it
(`npm run qa -- demo` builds it fresh first, as CI does on every push).
