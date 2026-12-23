## Bundles
A bundle is a whole setup of the app at once: which plugins are on, their settings, the sidebars' panels, the pinned
pages and the dashboards they need, the look, and optionally hotkeys and vault plugins. The user picks a layout in
Settings, Appearance (its first section: a drawn tile each, a click applies it with Undo; a new vault starts from
Zen, `.union/bundles/onboarding.json` until its welcome card closes). A tile's menu: Details… (its preview), Reset
(changed or tweaked), Save as new… (the one in use, named), Share…, Delete (the user's). Plugins also imports a
layout or pack someone shared: paste or drop its JSON on the page (Import…), or point it at a local bundle folder,
and its preview comes first. Union has no plugin directory or online store; a bundle arrives only as a file, a local
folder or text the user brings.
The app's own layouts: Zen (`zen`: only the file, a sidebar icon and a search field, a pinned guide in `Example/`,
no file tree, tab bar or right sidebar) and Research (`research`: References, a reference library cited as you write,
each paper's references on the right, unchanged). Other setups are shared as bundle files or local folders.
- **Kinds** (bundle.json's `kind`): a `layout` (the user calls it that: the layout picker's), a `pack` (mostly plugins
  and pages) or a `look` (a restyle, Glass). Unsaid: a look when it holds only appearance.json, themes and
  snippets, else a layout. A pack or a look is applied over the layout in use, which stays the one in use.
- **The user's look is theirs**: theme, colour scheme, fonts, animation, quick text size and translucency
  (`PERSONAL_LOOK`, core/look.ts). The app's layouts say none of them, saving leaves them out unless asked (`look`), and
  a bundle that doesn't say a key leaves it as it is: only a bundle about looks sets them.
- A bundle is a folder shaped like `.union/`, plus the vault files it needs. The user's are in
  `.union/bundles/<id>/` (the id is the folder's name):
  ```
  bundle.json        {"name": "Writing desk", "description": "One line on what it's for", "icon": "pen", "tint": "purple",
                      "kind": "layout", "guide": "Guides/How Writing desk works.md"}: guide is a note it brings saying in plain words how the setup
                      works (its pages, where things go, how to start); opened after applying (not with `quiet`), and skippable like any file
  plugins.json       {"disabled": [every app plugin that's off], "enabled": [opt-in ones that are on: its vault plugins, built-ins off by default like people]}
  sidebars.json      the panels, as .union/sidebars.json ({} is the default panels)
  pages.json         {"pinned": ["Dashboards/Desk.md", "Dashboards/Projects.md"]}
  appearance.json    {"density": "comfortable", "tabBar": false, ...}: the app's and saved ones say every key but the user's own
  editor.json        the editor's settings, as .union/editor.json ({"propertiesInDocument": "hidden"}): saved ones say those the app's set
  hotkeys.json       optional
  newtab.json        what a new tab shows, as .union/newtab.json (its `page`: a dashboard it brings, or a plugin's page;
                     `opens`: what ⌘T opens): saved ones say those the app's set
  plugins/<id>/data.json   a plugin's settings: those that differ from its defaults (saved: also the ones the app's bundles set)
  plugins/<id>/      a plugin's files in the bundle, with a manifest.json at its top: copied to .union/plugins/<id>/ when applied
                     (it runs code: applying asks the user, and their yes allows it on that machine; one already in the vault keeps waiting until allowed on its own)
  themes/<Name>/, snippets/<name>.css   themes and CSS snippets it uses, and the fonts the snippets load
  Dashboards/Desk.md any other file: a vault file at the same path (the dashboards it pins; Dashboards/ is the vault's
                     pages folder), added if there's none
  ```
  Each file is optional: a part left out stays as it is when the bundle is applied (no plugins.json: plugins aren't
  touched). `icon` is a lucide name, `tint` a colour's name. Settings marked "this machine's own" (who may reach it: allowUsers,
  allowRemote, a port) are never saved in a bundle nor set by one, and a number the user set higher (a history's days)
  is never lowered. Files may be text or not (an image, a font), up to 64 MB in all; one that can't be read is listed
  with why.
- A bundle of only some parts changes only those: one with just appearance.json (and themes, snippets) restyles any
  setup. To match a picture (a screenshot someone shared): pick the scheme closest to its colours or write a theme
  (`.union/themes/<Name>/`), its fonts, and a snippet for the rest (`vau docs app`, Appearance).
- Applying makes small edits: the plugin switches that change, the keys its files set (a value of the look, the editor or a
  setting that is the default removes the key), one pin at a time, and the files it brings only where there's none (nothing is ever
  deleted). A plugin it turns on writes its pages, as turning it on does (those already on don't); a plugin's page it pins (`Dashboards/Today.md`) is written if the pages folder has none. Pins become the
  bundle's pages, then the user's own as they were; dashboards the app brings (plugins', its own bundles' and imported
  ones') that it doesn't pin are unpinned, the files kept, and their snippets go off. Panels and pins become the vault's defaults
  (sidebars.json, pages.json) and the workspace the user is on follows them (its own panels go; its own pins get the
  same edits); other workspaces keep theirs, and tabs aren't touched.
- What it changed is kept in `.union/bundles/previous.json` until the next apply: "Restore previous layout" (the
  toast's Undo, the palette, `vau bundle restore`) puts each key, pin and panel back and trashes the files it added if
  they're unchanged.
- Each change of a plan has an id (`changes` in `bundle.show`: `plugin:<plugin>`,
  `setting:<plugin>.<key>`, `panels`, `file:<path>`, `pin:<path>`, `pins:order`, `appearance:<key>`, `editor:<key>`,
  `hotkey:<command>`, `newtab:<key>`), the same for the same bundle and setup. Applying with `skip` leaves those out (nor kept to restore);
  `vau bundle fork <id> --skip ...` saves the bundle without them as "My <Name>" (a value skipped is the current
  one, still said; a pin, file or plugin skipped is left out). In the app each is a ticked line of the bundle's
  preview (a tile's Details…): unticked, Apply and Try leave it out, and Save as "My <Name>" forks it (a plugin unticked takes its
  files with it, as does the page a pin needs).
- The layout applied last (`.union/bundles/applied.json`, with what it skipped) is in use (`inUse`); once the setup
  changes, `GET /api/bundles` gives it `modified` and `differs` (the ids that would apply). `vau bundle save --over <id>`
  keeps the changes: over one of the user's (its name, card and `from` kept), or as "My <Name>" (or `name`) for one of
  the app's. Saving makes the bundle saved the one in use, and the layout it came from untweaked.
- **Each layout's tweaks**: applying another while one is in use keeps what differs from it, as values, in
  `.union/bundles/tweaks/<id>.json` (`{"set": {"appearance.json": {"tabBar": true}}, "drop": [files left out]}`);
  applying it again brings them back (`tweaked` in `GET /api/bundles`; its preview is with them). `fresh` (`--fresh`,
  Reset; `?fresh=1` for its preview) applies it clean and forgets them. Restore puts tweaks back as they were.
- Apply's `quiet` opens nothing after (the answer's `open`: the guide it added, else its first pin): the welcome card.
- Saving names it "My <the layout in use>" when not named (`saveName` in `GET /api/bundles`).
- Trying one (`apply --trial`, `.union/bundles/trial.json`; Try on its preview): `vau bundle keep` ends it as an
  apply; restore puts back the setup from before. Another applied while trying ends the trial, and restore still goes
  back to before it. Meanwhile every window shows a bar at its foot, "Trying <Name>", with Revert and Keep.
- Another is in use too while applying it would change nothing (with its tweaks).
- Saving keeps the plugins a bundle brought as files in `plugins/<id>/`; the vault's own go as files only when asked.
  A plugin's page as it wrote it goes by its name (`Dashboards/Today.md`), other pinned dashboards as files. Sharing (export, Copy) leaves out pages with the user's own text and pins to their notes, unless
  asked (`--include`). `vau bundle import <local-folder-or-json>` adds a bundle; `plugins.json` entries that ask for an
  install are refused, a plugin's files go in `plugins/<id>/`. There is no bundle update or replace: importing the same
  bundle again adds another copy with a new id.
- **A bundle's link**: Union has no online bundle service. A bundle reaches another person as a file, a local folder,
  pasted text or a drop on the Plugins page; its preview comes first, and nothing is added or applied until the user asks.
- `vau bundle --help` (each is an op, `POST /api/ops/bundle.<name>`). An export is one JSON file:
  `{"union": "bundle", "format": 1, "id", "files": {"<path>": <JSON, text, or {"base64": ...} for bytes>}}`.
- To make one for the user, write the folder (pick blocks for its dashboards from `vau docs design`) and its guide, check it
  with `vau bundle show <id>`, and let them apply it: never apply one without asking, and never one that runs code.
