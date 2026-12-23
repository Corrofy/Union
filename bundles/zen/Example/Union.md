# About Union

Union is version 0.15.0: a personal Markdown vault that runs on Linux and Wayland, works offline, and ships as one executable. It is a fork of **Vaultite**, the original project. The fork keeps the parts that make a vault pleasant to use and removes the parts that made it slow, noisy or dependent on a service.

## What stays

- Your data is Markdown files in a folder you own. There is no database and no account.
- Notes, links, backlinks, graph view, canvases, tasks, properties, daily notes and templates stay.
- Plugins, bundles, the command palette, the terminal and the CLI are local. Settings live in `.union/`; runtime state lives with the app, never in your notes.
- The bundled fonts are Source Serif 4 for prose, JetBrains Mono Nerd Font for code and terminals, and STIX Two Math for equations.
- Shortcuts work from the first launch: ``Ctrl+` `` opens a terminal, `Ctrl+1`…`Ctrl+9` switch tabs, `Ctrl+Shift+B` shows the side panel and `Ctrl+E` cycles Reading → Writing → Source preview.
- Zen is the default layout: the file, a sidebar icon and a search field. Research is unchanged.

## What was removed

Union strips out AI, agents, chat, MCP, cloud sync, updater checks, plugin-directory fetches, remote machine-file browsing, and the Mac, iOS and Windows builds. There is no runtime network feature and no in-app document compiler; the PDF viewer reads pages only.

## Why

A note app should open quickly, stay quiet and keep working without a service. The file is the product: plain text, readable anywhere, with enough structure to link ideas together. Union keeps that core small, composes a few strong primitives, and leaves the rest to you.

Read [[Guide]] for shortcuts and command-line flags, or [[Markdown_is_beautiful]] for what a note can show.
