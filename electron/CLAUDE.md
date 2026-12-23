# Notes for `electron/`

Union is Linux/Wayland only. macOS, iOS and Windows builds, helpers and assets
are gone; a few dead `MAC` and `WIN` constants remain in shared TypeScript
(`mainbase.ts`).

- There is one app: `app.union.desktop`, product name `Union`, executable
  `union`. `electron/source.cjs` is its builder config; there is no Nightly,
  Main, release update channel or AppImage. `app:dev` is a development shell
  driven from this checkout, not a second installed app.
- Each vault is a window with its own server forked with
  `ELECTRON_RUN_AS_NODE` on a port kept per vault (so localStorage follows the
  vault), dying with the window. If a server here already serves that vault,
  the window attaches to it and answers its browser calls (`host.ts`).
  `vaults.json` is this computer's, never the vault's. `serverwatch.ts` keeps
  a window's server running and restarts one that fails.
- Files from outside a vault (Open with, a drop) are read or written only when
  the main process sent their path (`core/outside.ts`).
- The app's entry is its shell (`shell/`: `package.json` `main` is
  `shell/boot.mjs`), plain `.mjs` on Node's and Electron's own modules. It sets
  the app's name and id (`shell.json`), uses its own files as the code root and
  records attempts in userData/shell, reported in the first window's Errors.
  Its fingerprint comes from its files and `inputs.json`; changing one needs a
  new build.
- The command line has one source of truth, `shell/cli-flags.mjs`, read by the
  early shell, `cli.ts`/`argv.ts` and the generated Guides table. It accepts
  vault paths, `--vault`, `--new`, `--daily`, `--search`, `--no-restore`,
  `--config`, `--verbose`, `--help` and `--version`. A second launch routes
  its paths into the running app instead of opening another instance. There
  is no updater, feed check or staged install.
- Wayland: `main.ts` sets `ozone-platform-hint=auto` and uses the native
  Wayland session. There is no `--single-process`. Window icons come from
  `web/public/icon-512.png` (the taskbar and Alt+Tab).
- Debugging a live window: set `debugPort` in `vaults.json` (or
  `UNION_DEBUG_PORT`) to serve Chromium's DevTools protocol on 127.0.0.1, then
  connect read-only.
- The menu bar (`menu.ts`) holds the focused window's command ids, never a
  copy of what a command does. Only single Ctrl/Alt steps become accelerators;
  the page gets every key first.
- The first run opens Set up Union (`setupwin.ts`) and then the welcome card in
  the vault window (`web/src/components/Welcome.tsx`). A new vault gets `.union`
  and three example notes in `Example/`; an opened folder keeps its own files.
  Tests use `UNION_SETUP_HOME`.
- The Browser's pages: `web.ts` only re-exports its parts (`web*.ts`), layered
  with no import cycle: base, keys, paint, permissions, session, icons,
  accounts, logins, stack, spot, player, life, go, menus, page, handlers, each
  importing only those before it.
- Every window is an `AppWindow` (`appwindow.ts`): a BaseWindow whose page is a
  view, so it can go over a Browser page. A page-sized popup is its own window
  (`popup.ts`), never its opener's child.
