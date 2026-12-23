---
name: union-vault
description: Read and write a Union vault, a folder of Markdown files the Union app draws as pages (people, logs, notes, routines, books, projects, dashboards), through the vau CLI or the files themselves. Use in a folder with a .union/ directory, when the user mentions Union or vau, or asks to log, note or remember something in their vault.
license: Apache-2.0
---

# Union vault

When the vault has `.union/AGENTS.md`, read it rather than the rules below: the app writes it from the same source,
with the lines of the plugins that are on and the user's own rules. `vau ops` lists what the app can do, `vau docs`
reads a plugin's formats and `vau read` shows a note as the app draws it.

<!-- generated: core/AGENTS.md and the built-in plugins' forAgents lines (node tools/skills.ts writes this part) -->
Keep notes as plain Markdown. Do not add AI features or generated content to the vault.
<!-- end generated -->

## Without the app

No `vau` (a copy or a checkout of the vault): edit the files by the same rules, and the app reads them the next time
it opens the vault.
- A file's kind is its frontmatter `type:` (`person`, `log`, `note`, `book`, `project`, `routine`, `dashboard`...);
  without one it's a plain note. Copy the shape of a file of that kind already in the vault.
- Links are wikilinks: `[[Alice Park]]`, `[[Alice Park|Alice]]`, `[[Note#Heading]]`; `![[Note]]` on a line of its own
  shows that note there. Renaming a file by hand doesn't update its links: do it yourself.
- A `## Timeline` section holds dated lines, placed by date: `- 2026-09-28 · call · 30 min · Talked about the new job`.
- Leave `.union/` (the app's settings and its generated files) and `.trash/` alone.
- Each kind's format in full: `core/docs/` and each plugin's `AGENTS.md` in https://github.com/Union/union.
