---
type: note
kind: note
---

# Union guide

## Getting started

Union is a folder of Markdown files: your vault. Open one with Ctrl+O, run any command with Ctrl+P, or make a note with Ctrl+N. Every note is a plain file, so another editor reads it too. There's no account, cloud or database.

Zen shows the file, a sidebar icon and a search field; Ctrl+Shift+B shows or hides the sidebar. Add panels from Settings if you want a file tree or pinned pages. A tab is one place to work; split it with Ctrl+D. Settings holds the app's own choices, and each plugin's options live with that plugin.

## Writing and linking notes

Type in Reading mode to write. [[Another note]] links to a file, [[Another note#A heading]] to a section, and ![[Another note]] shows that note where you write. A line can end in an id (^line-id) so a link reaches just that line.

Put `key: value` lines between `---` at the top of a note to give it properties: a type, a date, tags. What a file is comes from its `type`, not its folder, so put files wherever you like. Notes in a `Templates` folder can be inserted from the command palette; `{{date}}` and `{{title}}` are filled in.

## Editor modes

Ctrl+E cycles Reading → Writing → Source preview → Reading. The current mode is named in the status bar and shown by the icon at the top of the file, and each step is a command in the palette with its key shown. Reading renders links, math and embeds; Writing shows the text as you type it; Source preview shows the file's raw text with its properties.

## Keyboard shortcuts

These are the defaults in the keymap. Rebind any of them in Settings > Hotkeys; the palette shows the keys that are in effect.

| Command | Keys |
| --- | --- |
| Open quick switcher | `Ctrl+O` |
| Open command palette | `Ctrl+P` |
| Open search in a tab | `Ctrl+Shift+F` |
| Find in current file or page | `Ctrl+F` |
| Search and replace in current file | `Ctrl+Alt+F` |
| Cycle editor mode | `Ctrl+E` |
| Settings | `Ctrl+,` |
| Open hotkeys | `Shift+/` |
| Show left sidebar | `Ctrl+Shift+B`, `Ctrl+\` |
| Show right sidebar | `Ctrl+Shift+\` |
| Navigate back | `Alt+ArrowLeft` |
| Navigate forward | `Alt+ArrowRight` |
| Open graph view | `Ctrl+G` |
| Open local graph | `Ctrl+Shift+G` |
| Create new note | `Ctrl+N` |
| Open new tab | `Ctrl+T` |
| Close current tab | `Ctrl+W` |
| Close all other tabs | `Ctrl+Alt+W` |
| Go to next tab | `Ctrl+Tab` |
| Go to previous tab | `Ctrl+Shift+Tab` |
| Go to tab #1 | `Ctrl+1` |
| Go to tab #2 | `Ctrl+2` |
| Go to tab #3 | `Ctrl+3` |
| Go to tab #4 | `Ctrl+4` |
| Go to tab #5 | `Ctrl+5` |
| Go to tab #6 | `Ctrl+6` |
| Go to tab #7 | `Ctrl+7` |
| Go to tab #8 | `Ctrl+8` |
| Go to last tab | `Ctrl+9` |
| Reopen closed tab | `Ctrl+Shift+T` |
| Search tabs… | `Ctrl+Shift+A` |
| Split right | `Ctrl+D` |
| Split down | `Ctrl+Shift+D` |
| Zoom in | `Ctrl+=` |
| Zoom out | `Ctrl+-` |
| Reset zoom | `Ctrl+0` |
| Undo | `Ctrl+Z` |
| Redo | `Ctrl+Shift+Z` |
| Bold | `Ctrl+B` |
| Italic | `Ctrl+I` |
| Highlight | `Ctrl+Shift+H` |
| Strikethrough | `Ctrl+Shift+X` |
| Code | `Ctrl+Shift+C` |
| Comment | `Ctrl+/` |
| Insert Markdown link | `Ctrl+K` |
| Paste as plain text | `Ctrl+Shift+V` |
| Toggle bullet list | `Ctrl+Shift+8` |
| Toggle numbered list | `Ctrl+Shift+7` |
| Toggle task list | `Ctrl+Shift+9` |
| Move line up | `Alt+ArrowUp` |
| Move line down | `Alt+ArrowDown` |
| Remove heading | `Ctrl+Alt+0` |
| Heading 1 | `Ctrl+Alt+1` |
| Heading 2 | `Ctrl+Alt+2` |
| Heading 3 | `Ctrl+Alt+3` |
| Heading 4 | `Ctrl+Alt+4` |
| Heading 5 | `Ctrl+Alt+5` |
| Heading 6 | `Ctrl+Alt+6` |
| Toggle fold on the current line | `Ctrl+Alt+[` |
| Fold all headings and lists | `Ctrl+Alt+Shift+[` |
| Unfold all headings and lists | `Ctrl+Alt+Shift+]` |
| Open today's daily note | `Ctrl+Alt+D` |
| Insert template | `Ctrl+Alt+Shift+T` |
| Export to PDF | `Ctrl+Shift+P` |
| Open terminal in new tab | ``Ctrl+``` |

## Terminal and command-line flags

Ctrl+` opens a terminal in a new tab. It starts your default shell as a login shell in the vault, with TERM set to xterm-256color. The terminal is a normal tab: split it, pin it or close it like any other.

The desktop app reads these flags at launch:

| Flag | What it does |
| --- | --- |
| `--vault <dir>` | open or create a vault at <dir> |
| `--new <name>` | create a note in the current vault |
| `--daily` | open today's daily note |
| `--search <text>` | open search with <text> prefilled |
| `--no-restore` | start without restoring the previous session |
| `--config <dir>` | use a different configuration directory |
| `--verbose -v` | print debug logs to the terminal |
| `--help -h` | show this help |
| `--version -V` | show the version |

Several paths may be given; a path opens a file or vault window. --help and --version answer without opening a window. A second launch opens its paths and notes in the running app.

## Graph view

"Open graph view" in the palette shows the whole vault as a graph: each Markdown file is a dot, and `[[links]]`, `![[embeds]]` and `[text](Note.md)` are the lines between them. Filter by text, tag, type or folder, colour the dots by folder or type, and click one to open its file. "Open local graph" shows one file's neighbours; the Local graph sidebar panel follows the file you are on, and dragging its heading into a pane keeps it as a tab. A `graph` block puts that local graph inside a note. Nothing is stored: the graph is read from your files.

## Canvas

"New canvas" makes a `.canvas` file in the open JSON Canvas format, so other apps can open the same board. Text cards hold Markdown, file cards hold notes or images, link cards preview a web page, and groups gather cards under a label; arrows join them. Drag to pan, scroll to zoom, and use Present to show each group as a slide. `![[Canvases/Plan.canvas]]` on a line of its own shows a picture of the board in a note.

## Vaults and templates

A vault is whichever folder you open. Union keeps preferences in `.union/` inside it: appearance, hotkeys, plugin settings and pages. Runtime state such as open tabs stays with the app, never in your notes. --vault opens or creates a vault at a folder; --config keeps the app's own configuration elsewhere.
