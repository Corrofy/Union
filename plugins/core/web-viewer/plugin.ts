import fs from "node:fs"
import { OpError, Plugin } from "../../../core/plugins.ts"
import { Kind, writeAtomic, type Vault } from "../../../core/vault.ts"
import { addBookmarks, addFolder, editBookmark, folderPath, readBookmarks, readFolders, removeBookmark, removeFolder, renameFolder, type Bookmark } from "./bookmarks.ts"
import { addRule, BLOCKED, makeRule, readRules, removeRule } from "./elements.ts"
import { siteName, styleFile, STYLES, template, type SiteStyle } from "./sitestyles.ts"
import { machineLogins } from "./machinelogins.ts"

export const plugin = new Plugin(import.meta.url)
machineLogins(plugin)

plugin.kind(new Kind({
  type: "bookmarks", collection: "bookmarks", file: "Bookmarks.md",
  parse: (_fm, body) => [{ body, links: readBookmarks(body), folders: readFolders(body) }, []],
  render: (b) => [{}, typeof b.body === "string" ? b.body : ""],
}))

type BookmarksNote = { id?: string; body?: string; links?: Bookmark[]; folders?: string[] }
const note = (): BookmarksNote | null => plugin.vault.get("bookmarks", "bookmarks")
plugin.state(() => ({ bookmarks: note()?.links ?? [], bookmarkFolders: note()?.folders ?? [], bookmarksNote: note() ? `${note()!.id}.md` : null, blockedElements: readRules(blockedText(plugin.vault)), siteStyles: siteStyles(plugin.vault) }))

const clean = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "")

plugin.op({
  id: "bookmarks.add",
  cli: "bookmark",
  summary: "Bookmark web pages: links added to the bookmarks note (Bookmarks.md) under their folder's heading.",
  help: `Bookmarks are a note of the user's, Bookmarks.md (type: bookmarks): a heading per folder (## Reading, ### Later
under it), a "- [title](url)" line per bookmark. The Browser's address bar suggests them. An address already there
isn't added again; a folder that isn't there yet gets its heading. links adds many at once.

  vau bookmark https://example.com/a --title "An article" --folder Reading
  vau bookmark https://example.com/b --folder "Reading/Later"`,
  kind: "write",
  params: {
    url: { type: "string", description: "the page's address (http or https)" },
    title: { type: "string", description: "its title (default its site)" },
    folder: { type: "string", description: "its folder, a path with / between levels (\"Reading/Later\"; default the top)" },
    links: { type: "array", description: "several at once, instead of url", items: { type: "object", properties: {
      url: { type: "string" }, title: { type: "string" }, folder: { type: "string" } } } },
  },
  args: ["url"],
  run: async (p) => {
    const given = Array.isArray(p.links) ? p.links : p.url ? [{ url: p.url, title: p.title, folder: p.folder }] : []
    const links: Bookmark[] = given.slice(0, 50_000).map((l) => ({ url: clean(l?.url, 4000), title: clean(l?.title, 300), folder: clean(l?.folder, 300) }))
    if (!links.length) throw new OpError("give a `url`, or `links`")
    const bad = links.find((l) => !/^https?:\/\/\S+$/i.test(l.url))
    if (bad) throw new OpError(`not a web address: ${bad.url || "(empty)"}`)
    const old = note()
    const { body, added } = addBookmarks(old?.body ?? "", links)
    if (!added) return { path: old ? `${old.id}.md` : null, added: 0, already: links.length }
    const saved = await plugin.vault.save("bookmarks", { body }, old?.id ?? null)
    return { path: saved ? `${saved.id}.md` : null, added, already: links.length - added }
  },
  text: (r) => (r.added ? `Added ${r.added} bookmark${r.added === 1 ? "" : "s"} to ${r.path}${r.already ? ` (${r.already} already there)` : ""}.`
    : `Already bookmarked${r.path ? ` in ${r.path}` : ""}.`),
  did: (p) => ({ action: "edit", text: Array.isArray(p.links) ? `Bookmarked ${p.links.length} pages` : `Bookmarked ${clean(p.url, 120)}` }),
})

async function changeNote(change: (body: string) => { body: string; did: boolean }) {
  const old = note()
  if (!old) return { path: null, changed: false }
  const r = change(old.body ?? "")
  if (r.did) await plugin.vault.save("bookmarks", { body: r.body }, old.id)
  return { path: `${old.id}.md`, changed: r.did }
}
const urlOf = (p: { url?: string }) => {
  const url = clean(p.url, 4000)
  if (!/^https?:\/\/\S+$/i.test(url)) throw new OpError(`not a web address: ${url || "(empty)"}`)
  return url
}

plugin.op({
  id: "bookmarks.edit",
  cli: "bookmark edit",
  summary: "Rename a bookmark, or move it to another folder (its line goes under that folder's heading) or before another.",
  help: `before puts it just before that bookmark (in the folder it goes to), as dragging it in the bookmarks bar does;
"" puts it last.

  vau bookmark edit https://example.com/a --folder Reading --before https://example.com/b`,
  kind: "write",
  params: {
    url: { type: "string", description: "the bookmark's address" },
    title: { type: "string", description: "its new title" },
    folder: { type: "string", description: "its new folder, a path with / between levels (\"\": the top)" },
    before: { type: "string", description: "the bookmark it goes just before, in its folder (\"\": last)" },
  },
  args: ["url"],
  run: async (p) => {
    const url = urlOf(p)
    if (typeof p.title !== "string" && typeof p.folder !== "string" && typeof p.before !== "string") throw new OpError("give a `title`, a `folder` or `before`")
    const change = { ...(typeof p.title === "string" ? { title: clean(p.title, 300) } : {}), ...(typeof p.folder === "string" ? { folder: clean(p.folder, 300) } : {}),
      ...(typeof p.before === "string" ? { before: clean(p.before, 4000) } : {}) }
    if (!readBookmarks(note()?.body ?? "").some((b) => b.url === url)) throw new OpError(`${url} isn't bookmarked`)
    return changeNote((body) => { const r = editBookmark(body, url, change); return { body: r.body, did: r.changed } })
  },
  text: (r) => (r.changed ? `Changed the bookmark in ${r.path}.` : "The bookmark was already so."),
  did: (p) => ({ action: "edit", text: `Changed the bookmark of ${clean(p.url, 120)}` }),
})

plugin.op({
  id: "bookmarks.remove",
  cli: "bookmark remove",
  summary: "Remove a bookmark: its line goes from the bookmarks note (its folder stays).",
  kind: "write",
  params: { url: { type: "string", description: "the bookmark's address" } },
  args: ["url"],
  run: async (p) => {
    const url = urlOf(p)
    return changeNote((body) => { const r = removeBookmark(body, url); return { body: r.body, did: r.removed > 0 } })
  },
  text: (r) => (r.changed ? `Removed the bookmark from ${r.path}.` : "It wasn't bookmarked."),
  did: (p) => ({ action: "edit", text: `Removed the bookmark of ${clean(p.url, 120)}` }),
})

plugin.op({
  id: "bookmarks.folder",
  cli: "bookmark folder",
  summary: "Make a bookmarks folder (its heading in Bookmarks.md), rename one, or remove one with what's in it.",
  help: `A folder is a heading of the bookmarks note; an empty one is a heading with nothing under it yet.

  vau bookmark folder "Reading/Later"                 # made, with Reading when it's missing
  vau bookmark folder Reading --rename Articles
  vau bookmark folder Reading --remove                # its bookmarks and folders too`,
  kind: "write",
  params: {
    folder: { type: "string", description: "the folder, a path with / between levels (\"Reading/Later\")" },
    rename: { type: "string", description: "its new name (its last level's)" },
    remove: { type: "boolean", description: "remove it, and everything in it" },
  },
  args: ["folder"],
  run: async (p) => {
    const folder = folderPath(clean(p.folder, 300))
    if (!folder) throw new OpError("give a `folder`")
    const old = note(), body = old?.body ?? ""
    const there = readFolders(body).some((f) => f.toLowerCase() === folder.toLowerCase())
    if ((p.remove || typeof p.rename === "string") && !there) throw new OpError(`there's no bookmarks folder ${folder}`)
    if (p.remove) {
      let removed = 0
      const r = await changeNote((b) => { const x = removeFolder(b, folder); removed = x.removed; return { body: x.body, did: x.found } })
      return { ...r, folder, removed, did: "removed" as const }
    }
    if (typeof p.rename === "string") {
      const name = clean(p.rename, 200)
      if (!name) throw new OpError("give the folder a name")
      const r = renameFolder(body, folder, name)
      if (r.taken) throw new OpError(`there's a folder named ${name} there already`)
      return { ...(await changeNote(() => ({ body: r.body, did: r.changed }))), folder, did: "renamed" as const, name }
    }
    const r = addFolder(body, folder)
    if (!r.added) return { path: old ? `${old.id}.md` : null, changed: false, folder, did: "made" as const }
    const saved = await plugin.vault.save("bookmarks", { body: r.body }, old?.id ?? null)
    return { path: saved ? `${saved.id}.md` : null, changed: true, folder, did: "made" as const }
  },
  text: (r) => (r.did === "removed" ? `Removed the folder ${r.folder}${r.removed ? ` and its ${r.removed} bookmark${r.removed === 1 ? "" : "s"}` : ""} from ${r.path}.`
    : r.did === "renamed" ? (r.changed ? `Renamed the folder ${r.folder} to ${r.name} in ${r.path}.` : "The folder was already so named.")
    : r.changed ? `Made the folder ${r.folder} in ${r.path}.` : `There's a folder ${r.folder} already${r.path ? ` in ${r.path}` : ""}.`),
  did: (p) => ({ action: "edit", text: p.remove ? `Removed the bookmarks folder ${clean(p.folder, 120)}` : typeof p.rename === "string"
    ? `Renamed the bookmarks folder ${clean(p.folder, 120)}` : `Made the bookmarks folder ${clean(p.folder, 120)}` }),
})


const textOf = (v: Vault, rel: string) => { try { return fs.readFileSync(v.abs(rel), "utf8") } catch { return "" } }
const blockedText = (v: Vault) => textOf(v, BLOCKED)
const RULES_HELP = `Rules are standard hiding rules, a site, ## and a CSS selector (youtube.com##ytd-reel-shelf-renderer), as
in uBlock Origin and Brave; with no site, every site. They're kept in ${BLOCKED}, a heading per site, and the desktop
app's web pages hide what they match as soon as it changes.`

function ruleFrom(p: { rule?: unknown; site?: unknown }) {
  const r = makeRule(clean(p.rule, 2000), clean(p.site, 300) || undefined)
  if (!r) throw new OpError("give a rule like youtube.com##ytd-reel-shelf-renderer, or a CSS selector and `site`")
  return r
}

plugin.op({
  id: "web-viewer.block",
  cli: "browser block",
  summary: "Hide part of a website in the desktop app's browser: a hiding rule added to the blocked elements list.",
  help: `${RULES_HELP} Prefer selectors that last: a custom element's name, an id, a semantic attribute, not a generated class.

  vau browser block "youtube.com##ytd-reel-shelf-renderer"
  vau browser block "#related" --site youtube.com`,
  kind: "write",
  params: {
    rule: { type: "string", required: true, description: "a rule (site##selector), or a CSS selector with site" },
    site: { type: "string", description: "the site it hides on (youtube.com), when rule is a selector; none: every site" },
  },
  args: ["rule"],
  run: (p, ctx) => {
    const r = ruleFrom(p)
    const { body, added } = addRule(blockedText(ctx.vault), r)
    if (added) writeAtomic(ctx.vault.abs(BLOCKED), body)
    return { rule: r.rule, path: BLOCKED, added }
  },
  text: (r) => `${r.added ? "Hidden" : "Already hidden"}: ${r.rule} (${r.path})`,
  did: (p) => ({ action: "edit", text: `Hid ${clean(p.rule, 120)} in web pages` }),
})

plugin.op({
  id: "web-viewer.unblock",
  cli: "browser unblock",
  summary: "Show again what a hiding rule of the blocked elements list hid: the rule taken out of it.",
  help: `  vau browser unblock "youtube.com##ytd-reel-shelf-renderer"`,
  kind: "write",
  params: {
    rule: { type: "string", required: true, description: "the rule, as browser blocked lists it" },
    site: { type: "string", description: "its site, when rule is a selector" },
  },
  args: ["rule"],
  run: (p, ctx) => {
    const r = ruleFrom(p)
    const { body, removed } = removeRule(blockedText(ctx.vault), r.rule)
    if (removed) writeAtomic(ctx.vault.abs(BLOCKED), body)
    return { rule: r.rule, removed }
  },
  text: (r) => (r.removed ? `Shown again: ${r.rule}` : `Not in the list: ${r.rule}`),
  did: (p) => ({ action: "edit", text: `Showed ${clean(p.rule, 120)} again in web pages` }),
})

plugin.op({
  id: "web-viewer.blocked",
  cli: "browser blocked",
  summary: "The hiding rules of the blocked elements list: what the user hid in web pages, for a site or all.",
  help: `${RULES_HELP}

  vau browser blocked
  vau browser blocked youtube.com`,
  kind: "read",
  params: { site: { type: "string", description: "only this site's (and every site's)" } },
  args: ["site"],
  run: (p, ctx) => {
    const site = clean(p.site, 300).toLowerCase().replace(/^www\./, "")
    return { path: BLOCKED, rules: readRules(blockedText(ctx.vault)).filter((r) => !site || !r.site || site === r.site || site.endsWith(`.${r.site}`)).map((r) => r.rule) }
  },
  text: (r) => (r.rules.length ? `${r.rules.join("\n")}\n\n(${r.path})` : "Nothing hidden."),
})


function siteStyles(v: Vault): SiteStyle[] {
  let names: string[] = []
  try { names = fs.readdirSync(v.abs(STYLES)) } catch { return [] }
  return names.filter((n) => n.endsWith(".css") && siteName(n.slice(0, -4)) === n.slice(0, -4)).sort()
    .map((n) => ({ site: n.slice(0, -4), path: `${STYLES}/${n}`, css: textOf(v, `${STYLES}/${n}`) }))
}

plugin.op({
  id: "web-viewer.style",
  cli: "browser style",
  summary: "A website's own CSS in the desktop app's browser, in the vault's look: read, write or remove a site's style.",
  help: `Each site's style is a CSS file, ${STYLES}/<site>.css, added to its pages (its subdomains' too) as soon as it's
saved; each declaration wins over the site's own, so no !important. The vault's look is there as variables, kept up to
date as it changes: --vault-background, --vault-foreground, --vault-card, --vault-muted, --vault-muted-foreground,
--vault-primary, --vault-accent, --vault-border (and the rest of the app's colours), --vault-font-ui, --vault-font-text,
--vault-font-code, --vault-radius, --vault-color-scheme (light or dark), --vault-paper-filter (a filter for what's drawn on
a canvas, white paper and black text onto the card and foreground in the dark, none in the light). Use them rather than colours of your own, so the
site follows the vault's scheme. Prefer selectors that last (a custom element's name, an id, a semantic attribute). The
user turns a site's style off in the page's Shields menu (setting unstyled).

A page's dark mode: while the app is dark, a light page is darkened by Chromium's auto dark mode, which can leave a
mid-light box (#ccc) light under text it made light. A style that makes the page dark itself replaces that: put it in
@media (prefers-color-scheme: dark) to leave the light look alone, the page's background and boxes onto
--vault-background and --vault-card, its text --vault-foreground, links --vault-primary. Read the page's colours first
(vau browser evaluate <tab> with getComputedStyle), then check them again once written: it applies at once, no reload.

  vau browser style                          (the sites that have one)
  vau browser style youtube.com              (its CSS and file)
  vau browser style youtube.com --css "$(cat youtube.css)"
  vau browser style youtube.com --remove`,
  kind: "write",
  params: {
    site: { type: "string", description: "the site (youtube.com); none: the sites that have a style" },
    css: { type: "string", description: "its whole CSS, replacing what it had" },
    remove: { type: "boolean", description: "remove its style (the file goes to the trash)" },
  },
  args: ["site"],
  run: (p, ctx) => {
    const v = ctx.vault
    if (!clean(p.site, 300)) return { sites: siteStyles(v).map((s) => s.site) }
    const site = siteName(clean(p.site, 300))
    if (!site) throw new OpError("give a `site` like youtube.com")
    const rel = styleFile(site), had = fs.existsSync(v.abs(rel))
    if (p.remove === true) {
      if (had) v.toTrash(rel)
      return { site, path: rel, removed: had }
    }
    if (typeof p.css === "string") {
      if (p.css.length > 500_000) throw new OpError("that's more CSS than a site's style takes (500 KB)")
      writeAtomic(v.abs(rel), p.css.endsWith("\n") ? p.css : `${p.css}\n`)
      return { site, path: rel, written: true }
    }
    return { site, path: rel, css: had ? textOf(v, rel) : null, template: had ? undefined : template(site) }
  },
  text: (r) => r.sites ? (r.sites.length ? r.sites.join("\n") : "No site has a style.")
    : r.removed !== undefined ? (r.removed ? `Removed ${r.site}'s style.` : `${r.site} has no style.`)
    : r.written ? `Wrote ${r.site}'s style (${r.path}): its pages show it now.`
    : r.css !== null ? `${r.path}\n\n${r.css}` : `${r.site} has no style yet. A new one starts as:\n\n${r.template}`,
  did: (p) => (p.remove === true ? { action: "edit", text: `Removed ${clean(p.site, 120)}'s style in web pages` }
    : typeof p.css === "string" ? { action: "edit", text: `Styled ${clean(p.site, 120)} in web pages` }
    : { text: p.site ? `Read ${clean(p.site, 120)}'s style` : "Listed the sites with a style" }),
})
