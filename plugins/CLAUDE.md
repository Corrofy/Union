# Notes for `plugins/`

## How it's built

- Built-in plugins are `plugins/core/<id>/`: the `alwaysOn` ones are the app itself (no switch, not on the Plugins
  page, nor in bundles), the `essential` ones are on from the start, the rest are `offByDefault`. Vault plugins are
  installed into a vault or written by the user; they are not part of this checkout.
- The core is generic primitives; what assumes one person's life (a job, a bank's CSV, one tool) belongs in a vault
  plugin.
- A plugin is one folder, found by glob (no registration). The backend is the `Plugin` class (`core/plugins.ts`), the
  frontend `definePlugin` (`web/src/core/define.ts`): their doc comments are the reference.
- `forAgents` (manifest) is one line read while the plugin is on: only what a CLI caller must know up front. Formats go
  in the plugin's `AGENTS.md` (`vau docs <id>`); a short guide beside it, `docs/<topic>.md` (`vau docs <topic>`).
- Ask for a service (`plugin.provide` / `plugin.ask`), never for a plugin's id. Whether a plugin is off:
  `plugin.isOff()` / `vault.switchedOff()`.
- A new app plugin: decide whether each built-in bundle turns it on (`bundles/CLAUDE.md`).
- A plugin's `pages/*.md` are written once, as the user's files, when it's turned on (`core/pages.ts`): a change to
  one reaches only vaults that turn it on later, never the copies already written.

## The rules

`core/rules.ts` checks them (`npm run check`).

1. A plugin's data is vault files or its settings (`.union/plugins/<id>/data.json`: what the user sets). What it
   keeps for itself (what's open, where something stopped, a day's reminder sent) is runtime state: `plugin.keep` /
   `plugin.kept` (core/kept.ts), `shared` when every machine serving the vault should have it. Files on the server's
   machine (`plugin.localDir()`, `plugin.dayLog`) hold disposable logs (history, activity, errors).
2. Live data (calendar events, stats) stays out of the vault: `plugin.memo` (keyed on `fn.name`: name the function) or
   `plugin.writeCache` (kept, shared; `here` for what each machine works out itself). Files show it through blocks.
3. Secrets: `plugin.secrets()` (`data/config.json`). A setting the manifest marks `local` is this machine's
   (`core/trust.ts`), so a synced vault can't set it.
4. A vault setting never chooses a program to run here: the owner's yes is `plugin.allows` / `plugin.allow`, kept on
   this machine. What only the owner may (a shell): `plugin.ownerOnly(req)`.
5. Imports: `@union`, its own folder and the modules plugins it `requires` export (`@plugins/<id>/<module>`, its
   manifest's `exports`; a running backend via `plugin.peer(id).exports`); the backend reaches the core only through
   `CORE_FOR_PLUGINS` (an app plugin's also `core/desktop/`, the desktop app's contracts: never the plugin API).
   Settings come through the API, never from disk. A vault plugin's npm packages are only
   `PLUGIN_PACKAGES` (core/rules.ts), part of the plugin API: each stays in `dependencies`; dropping one breaks plugins.
6. What it writes outside `.union/` on its own, its manifest's `writes` declares (`core/CLAUDE.md`, write gate).

## Blocks

- A block needs both sides and a declaration: the React render (`index.tsx`), the text (`plugin.block`: what
  `/api/render` shows), and its manifest entry, the contract both sides, the editor and the docs read.
- A block is a view, never data: the backend never shows blocks to a kind (`prose()`), and API writes patch around
  them.
- A file format a plugin draws gives its text through the service `text:<ext>` (render and search read it).

## Vault plugins

- Same shape and rules; the backend imports the core as `@union/core/plugins.ts`. Guide: `core/docs/vault-plugins.md`.
- Off until turned on and allowed on this machine (`core/trust.ts`): plugins.json syncs and travels with shared vaults
  and bundles, so what may run is this machine owner's yes to a plugin's content hash. Its code changed since, it waits
  again (its notes, Markdown no manifest command runs, and its settings don't count: text, never imported): it stays
  paused until the owner allows it again and is listed in Errors, so a cleanup can't let it go quiet for days.
- Once allowed it's code on the server's machine: the rules are hygiene, not a sandbox. A plugin is installed from a
  local folder; its lock says where it came from and the hash of its files, not a version to update to.

## Gotchas

- File history: a whole top-level folder missing (iCloud) isn't a delete.
- Canvas (`canvas/Board.tsx`) never renders React for a pan or zoom (the view lives in a ref).
