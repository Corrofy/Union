// Writes the bundled guide from the real hotkeys and CLI flags. `node tools/generate_guides.ts --check` proves it's fresh.
import fs from "node:fs"
import path from "node:path"
import { FLAGS } from "../electron/shell/cli-flags.mjs"

const ROOT = path.resolve(import.meta.dirname, "..")
const GUIDE = path.join(ROOT, "bundles/zen/Example/Guide.md")

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string")

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(p))
    else if (/\.tsx?$/.test(entry.name)) out.push(p)
  }
  return out
}

function commandLabels(): Record<string, string> {
  const out: Record<string, string> = {}
  const files = [...sourceFiles(path.join(ROOT, "web/src")), ...sourceFiles(path.join(ROOT, "plugins/core"))]
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8")
    for (const m of text.matchAll(/id:\s*"([^"]+)",\s*(?:name|label):\s*"([^"]+)"/g)) out[m[1]] ??= m[2]
    for (const m of text.matchAll(/\[\s*"([a-z][a-z0-9-]*:[a-z0-9-]+)",\s*"([^"]+)"[,\]]/g)) out[m[1]] ??= m[2]
  }
  for (let n = 1; n <= 8; n++) out[`tab:goto-${n}`] ??= `Go to tab #${n}`
  return out
}

function hotkeys(): [string, string[]][] {
  const parsed: unknown = JSON.parse(fs.readFileSync(path.join(ROOT, "bundles/zen/hotkeys.json"), "utf8"))
  if (!isRecord(parsed)) throw new Error("the Zen hotkeys aren't an object")
  return Object.entries(parsed).map(([id, value]) => {
    if (!isStrings(value)) throw new Error(`the keys for ${id} aren't strings`)
    return [id, value]
  })
}

const keyHint = (key: string) => key.split("+").map((part) => part === "Mod" ? "Ctrl" : part).join("+")
const cell = (s: string) => {
  const ticks = "`".repeat(Math.max(1, ...(s.match(/`+/g) ?? []).map((m) => m.length + 1)))
  return `${ticks}${s.replace(/\|/g, "\\|")}${ticks}`
}

function guide(): string {
  const names = commandLabels()
  const shortcuts = hotkeys().map(([id, keys]) => `| ${names[id] ?? id} | ${keys.map((k) => cell(keyHint(k))).join(", ")} |`).join("\n")
  const flags = FLAGS.map((f) => `| ${cell([f.name, ...(f.short ? [f.short] : []), ...(f.arg ? [f.arg] : [])].join(" "))} | ${f.detail} |`).join("\n")
  return `---
type: note
kind: note
---

# Union guide

## Getting started

Union is a folder of Markdown files: your vault. Open one with Ctrl+O, run any command with Ctrl+P, or make a note with Ctrl+N. Every note is a plain file, so another editor reads it too. There's no account, cloud or database.

Zen shows the file, a sidebar icon and a search field; Ctrl+Shift+B shows or hides the sidebar. Add panels from Settings if you want a file tree or pinned pages. A tab is one place to work; split it with Ctrl+D. Settings holds the app's own choices, and each plugin's options live with that plugin.

## Writing and linking notes

Type in Reading mode to write. [[Another note]] links to a file, [[Another note#A heading]] to a section, and ![[Another note]] shows that note where you write. A line can end in an id (^line-id) so a link reaches just that line.

Put \`key: value\` lines between \`---\` at the top of a note to give it properties: a type, a date, tags. What a file is comes from its \`type\`, not its folder, so put files wherever you like. Notes in a \`Templates\` folder can be inserted from the command palette; \`{{date}}\` and \`{{title}}\` are filled in.

## Editor modes

Ctrl+E cycles Reading → Writing → Source preview → Reading. The current mode is named in the status bar and shown by the icon at the top of the file, and each step is a command in the palette with its key shown. Reading renders links, math and embeds; Writing shows the text as you type it; Source preview shows the file's raw text with its properties.

## Keyboard shortcuts

These are the defaults in the keymap. Rebind any of them in Settings > Hotkeys; the palette shows the keys that are in effect.

| Command | Keys |
| --- | --- |
${shortcuts}

## Terminal and command-line flags

Ctrl+\` opens a terminal in a new tab. It starts your default shell as a login shell in the vault, with TERM set to xterm-256color. The terminal is a normal tab: split it, pin it or close it like any other.

The desktop app reads these flags at launch:

| Flag | What it does |
| --- | --- |
${flags}

Several paths may be given; a path opens a file or vault window. --help and --version answer without opening a window. A second launch opens its paths and notes in the running app.

## Graph view

"Open graph view" in the palette shows the whole vault as a graph: each Markdown file is a dot, and \`[[links]]\`, \`![[embeds]]\` and \`[text](Note.md)\` are the lines between them. Filter by text, tag, type or folder, colour the dots by folder or type, and click one to open its file. "Open local graph" shows one file's neighbours; the Local graph sidebar panel follows the file you are on, and dragging its heading into a pane keeps it as a tab. A \`graph\` block puts that local graph inside a note. Nothing is stored: the graph is read from your files.

## Canvas

"New canvas" makes a \`.canvas\` file in the open JSON Canvas format, so other apps can open the same board. Text cards hold Markdown, file cards hold notes or images, link cards preview a web page, and groups gather cards under a label; arrows join them. Drag to pan, scroll to zoom, and use Present to show each group as a slide. \`![[Canvases/Plan.canvas]]\` on a line of its own shows a picture of the board in a note.

## Vaults and templates

A vault is whichever folder you open. Union keeps preferences in \`.union/\` inside it: appearance, hotkeys, plugin settings and pages. Runtime state such as open tabs stays with the app, never in your notes. --vault opens or creates a vault at a folder; --config keeps the app's own configuration elsewhere.
`
}

const text = guide()
if (process.argv.includes("--check")) {
  const onDisk = fs.existsSync(GUIDE) ? fs.readFileSync(GUIDE, "utf8") : ""
  if (onDisk !== text) {
    console.error("The bundled guide is out of date. Run: node tools/generate_guides.ts")
    process.exit(1)
  }
  console.log("The bundled guide is current")
} else {
  fs.mkdirSync(path.dirname(GUIDE), { recursive: true })
  fs.writeFileSync(GUIDE, text)
  console.log(`Wrote ${path.relative(ROOT, GUIDE)}`)
}
