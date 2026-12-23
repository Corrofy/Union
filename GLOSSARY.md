# Glossary

Union's words, as the code and its docs use them. Use these, not the ones under _Avoid_.

## The user's things

**Vault**: the folder of Markdown files that is all of the user's data, and the app's settings in its `.union/`.
_Avoid_: database, workspace (that's a desk, below), library.

**File**: one file in the vault; a **note** when it's Markdown. Its **kind** is its `type:` field (a person, a log, a
task's note), and says its format.
_Avoid_: document, record, entry.

**Block**: a fenced view in a note (```` ```block-person ````) that the app draws in place: a view, never data.
_Avoid_: widget, embed, component.

**Setting**: a choice the user makes about how the app works, kept as a file in `.union/`.
_Avoid_: config (that's the server's own, out of the vault), preference.

**Kept state**: what's open and what's cached (tabs, a place in a video), kept by the server and shared with the
other machines, never in the vault.
_Avoid_: settings, session state.

## The app

**Plugin**: a feature. An **app plugin** ships with Union; a **vault plugin** is installed into a vault.
_Avoid_: extension, add-on, module.

**Op** (operation): one thing the app can do, with its arguments and answer; the same op is a `vau` command and an
HTTP call.
_Avoid_: endpoint, action, command (that's the palette's).

**Bundle**: a whole setup at once (plugins, panels, pinned pages, look). A **layout** is one the user picks, a
**pack** adds plugins and pages, a **look** restyles.
_Avoid_: template, theme, preset.

**Workspace**: a desk: its tabs, sidebars, pinned pages and open folders, shared by every device on it.
_Avoid_: vault, project.

**Tab**: one open file, page or terminal. **Pane**: where tabs show, side by side when split.
**Sidebar**: a stack of **panels** on either side. **Palette**: the searchable list of commands and files.
**Sheet**: a dialog that slides over the page. **Look**: the app's appearance (theme, fonts, translucency).
_Avoid_: window (the desktop app's own), view, modal.

## Machines and terminals

**Machine**: a computer running Union's server, each with its own terminals; the user's machines share kept state.
_Avoid_: host, node, device (a device is what the user looks through: a phone or a browser).

**Terminal**: a plain login shell in the vault. A program the user starts there, such as a compiler, is outside
Union: the app does not run, prompt or configure it.
_Avoid_: console, command line, session.

**Toast**: a short message the app shows and clears on its own, never a vault file.
_Avoid_: notification, inbox, message.
