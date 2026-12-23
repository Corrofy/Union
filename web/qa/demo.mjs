// The web demo (npm run build:demo) in Chrome and WebKit, under /demo/ or at <demo url>, not the base url tools/qa.ts fills.
// Exercises the one-note sample, editing and Reset, the two built-in bundles and local bundle imports.
// WRITES only the browser profile it makes.
//   node web/qa/demo.mjs [<demo url>]
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { ROOT, launch, qa, until } from "./lib/qa.mjs"
const { check, done } = await qa(import.meta.url, { chrome: false })

const DIST = path.join(ROOT, "web/dist-demo")
let base = process.argv[2], server = null
if (!base) {
  if (!fs.existsSync(path.join(DIST, "index.html"))) { console.error("demo: no web/dist-demo (npm run build:demo first)"); process.exit(1) }
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" }
  server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/demo\//, "")
    const file = path.join(DIST, rel || "index.html")
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream" })
    res.end(fs.readFileSync(file))
  })
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok))
  base = `http://127.0.0.1:${server.address().port}/demo/`
}

async function visit(name, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await ctx.newPage()
  // (WebKit fails the fetches a page leaving had going "due to access control checks": the old page's, not an error)
  const errors = []
  let leaving = false
  const noiseAsAppErrorsHasIt = (e) => e.message.startsWith("ResizeObserver loop")
  page.on("pageerror", (e) => { if (!leaving && !noiseAsAppErrorsHasIt(e)) errors.push(e.stack || e.message) })
  ctx.on("weberror", (e) => { if (!leaving) errors.push(String(e.error())) })
  const leave = async () => { leaving = true; await page.goto("about:blank").finally(() => { leaving = false }) }
  const api = (method, p, body) => page.evaluate(async ([method, p, body]) => {
    const r = await fetch(`api/${p}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
    return { status: r.status, json: await r.json().catch(() => null) }
  }, [method, p, body])
  const drawn = () => page.waitForFunction(() => document.getElementById("vau-boot-error") || document.querySelector("#root [data-pane]"), null, { timeout: 30000 })
    .then(() => page.evaluate(() => document.getElementById("vau-boot-error")?.innerText ?? "")).catch(() => "nothing drawn in 30 s")
  const open = async (file) => { await leave(); await page.goto(`${base}#view/files/file/${encodeURIComponent(file)}`); await drawn() }
  const shown = () => page.evaluate(() => document.querySelector("[data-pane]")?.innerText ?? "")
  const is = (what, ok, got) => check(`${name}: ${what}`, ok, got)

  await page.goto(base)
  const screen = await drawn()
  is("starts", !screen, screen)
  is("says it's a demo", await page.getByText("Demo: your edits stay in this browser").isVisible())
  const tree = () => page.locator("aside[data-side=left]").first().innerText()
  is("the sample's one note is in the sidebar", await until(async () => (await tree()).includes("Welcome"), 10000), await tree())
  const notes = ((await api("GET", "files")).json?.files ?? []).filter((f) => f.path.endsWith(".md") && !f.path.startsWith("."))
  is("the sample has only Welcome.md", notes.length === 1 && notes[0].path === "Welcome.md", notes)

  await open("Welcome.md")
  is("a note opens in the editor", await until(async () => (await page.locator(".cm-content").count()) > 0 && (await shown()).includes("This is your vault"), 15000), (await shown()).slice(0, 200))

  const found = await api("POST", "ops/file.search", { query: "Markdown" })
  is("search finds the note", found.status === 200 && JSON.stringify(found.json).includes("Welcome.md"), found)

  const refused = await api("PATCH", "config/plugins", { disabled: [] })
  is("a plugin that needs a machine isn't turned on", refused.status === 403 && /needs the Union app/.test(refused.json?.error), refused)

  const MARK = "Edited in the demo"
  const saved = async () => JSON.stringify((await api("GET", "file?path=Welcome.md")).json).includes(MARK)
  await open("Welcome.md")
  await page.locator(".cm-content").click({ timeout: 15000 })
  await page.keyboard.press("ControlOrMeta+End")
  await page.keyboard.type(`\n${MARK}\n`)
  const autosaved = await until(saved, 15000)
  const history = () => api("GET", "history?path=Welcome.md").then((r) => r.json)
  is("file history kept its text from before the edit", await until(async () => (await history())?.versions?.length > 0, 15000), await history())
  await open("Welcome.md")
  is("an edit is kept across a reload", await until(async () => (await shown()).includes(MARK), 15000), (await shown()).slice(-300))
  is("and the server has it", autosaved && await saved())

  await page.getByRole("button", { name: "Reset" }).click()
  await page.locator("[data-confirm] button", { hasText: "Reset" }).click()
  await page.waitForURL((u) => !u.hash, { timeout: 10000 }).catch(() => {})
  await drawn()
  await open("Welcome.md")
  is("Reset brings the sample back", await until(async () => { const t = await shown(); return !t.includes(MARK) && t.includes("This is your vault") }, 15000), (await shown()).slice(-300))

  await leave()
  await page.goto(`${base}?bundle=zen`)
  await drawn()
  const bundles = (await api("GET", "bundles")).json, plugins = (await api("GET", "config/plugins")).json
  is("?bundle=zen starts on that bundle", bundles?.previous?.bundle === "zen" && !plugins?.enabled?.includes("dispatch"),
    { previous: bundles?.previous, enabled: plugins?.enabled })
  is("...and opens its guide", await until(async () => (await shown()).includes("Union guide"), 15000), (await shown()).slice(0, 300))

  const PACK = "local-pack"
  const pack = { union: "bundle", format: 1, id: PACK, files: {
    "bundle.json": { name: "Local pack" },
    "plugins.json": { disabled: [], enabled: ["anchorage"] },
    "plugins/anchorage/manifest.json": { id: "anchorage", name: "Anchorage", description: "Made up.", version: "1.0.0" },
    "plugins/anchorage/plugin.ts": 'import { Plugin } from "@union/core/plugins.ts"\nexport const plugin = new Plugin(import.meta.url)\n',
  } }
  const preview = await api("POST", "bundles/import/preview", { file: pack })
  is("a local bundle with plugin files previews", preview.status === 200 && !preview.json?.error && preview.json?.bundle?.id === PACK &&
    !(preview.json?.files ?? []).some((f) => f.startsWith("plugins/")), preview.json)
  const install = { ...pack, id: "no-install", files: { ...pack.files, "plugins.json": { ...pack.files["plugins.json"], install: { anchorage: { source: "alice/anchorage" } } } } }
  const refusedInstall = await api("POST", "bundles/import/preview", { file: install })
  is("plugins.json install entries are refused", refusedInstall.status === 400 && /install isn't supported/.test(refusedInstall.json?.error ?? ""), refusedInstall)
  const imported = await api("POST", "bundles/import", { file: pack })
  const info = (await api("GET", `demo/bundle/${PACK}`)).json
  is("the demo says a bundle's local plugin files don't run here", imported.status === 200 && info?.id === PACK && info?.notInDemo?.includes("Anchorage"), { imported, info })

  await leave()
  await page.goto(`${base}?bundle=research`)
  await drawn()
  is("?bundle=research opens its paper, its citations in APA and its references beside it",
    await until(async () => decodeURIComponent(page.url()).includes("Papers/Paper machines/Draft.md") && (await page.locator(".cm-citation").count()) > 3 &&
      (await page.locator("[data-references-panel] [data-reference]").count()) > 10, 30000) &&
    /\(Bush, 1945\)/.test(await page.locator(".cm-citation").first().innerText()), [page.url(), await page.locator("[data-sonner-toast]").allInnerTexts()])
  const researchTree = await tree()
  is("...in a researcher's vault of its own, none of the sample's notes, and nothing said left out", /Conferences/.test(researchTree) &&
    /Reading notes/.test(researchTree) && !/Welcome/.test(researchTree) &&
    !(await page.locator("[data-sonner-toast]").allInnerTexts()).some((t) => /need the Union app|made up/.test(t)), researchTree)
  await page.evaluate(() => postMessage({ type: "union-demo:apply", bundle: "zen" }, location.origin))
  is("...and another layout picked goes back to the main space on Zen",
    await until(() => !page.url().includes("bundle=research") && page.url().includes("bundle=zen"), 20000), page.url())

  await page.getByRole("button", { name: "Reset" }).click()
  await page.locator("[data-confirm] button", { hasText: "Reset" }).click()
  await page.waitForURL((u) => !u.hash, { timeout: 10000 }).catch(() => {})
  await drawn()
  is("Reset there starts Zen again", page.url().includes("bundle=zen") && (await api("GET", "bundles")).json?.previous?.bundle === "zen", page.url())
  is("throws nothing", !errors.length, errors.slice(0, 5))
  await browser.close()
}

try {
  await visit("chrome", await launch())
  const { webkit } = await import("playwright-core")
  if (fs.existsSync(webkit.executablePath())) await visit("webkit", await webkit.launch())
  else console.log("webkit: skipped (npx playwright-core install webkit)")
} finally {
  server?.close()
}
await done()
