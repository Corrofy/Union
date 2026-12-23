// A machine's menu, in the Machines panel (click and right-click) and the machines view. Shells always open here with
// Ctrl+`, so a machine's own menu only offers to open its app. Turns Machines on and lists two machines (put back after).
//   node web/qa/machinemenu.mjs <base url> <vault path>
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { qa, until, wait } from "./lib/qa.mjs"
const { args: [B, VAULT], browser, check, watch, done } = await qa(import.meta.url)
const keep = (p) => { const f = path.join(VAULT, p); let t = null; try { t = readFileSync(f, "utf8") } catch { /* none */ } return () => (t === null ? rmSync(f, { force: true }) : writeFileSync(f, t)) }
const restore = [keep(".union/plugins.json"), keep(".union/sidebars.json"), keep(".union/plugins/machines/data.json")]
const plugins = (() => { try { return JSON.parse(readFileSync(path.join(VAULT, ".union/plugins.json"), "utf8")) } catch { return {} } })()
writeFileSync(path.join(VAULT, ".union/plugins.json"), JSON.stringify({ ...plugins, disabled: (plugins.disabled ?? []).filter((p) => p !== "machines"), enabled: [...(plugins.enabled ?? []), "machines"] }))
mkdirSync(path.join(VAULT, ".union/plugins/machines"), { recursive: true })
writeFileSync(path.join(VAULT, ".union/plugins/machines/data.json"), JSON.stringify({ machines: [
  { id: "here", label: "Here", url: B.replace(/\/$/, "") },
  { id: "there", label: "There", url: "http://127.0.0.1:1" },
] }))
writeFileSync(path.join(VAULT, ".union/sidebars.json"), JSON.stringify({ left: ["search:search", "machines:machines", "files:files"], right: [] }))

const page = watch(await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage())
const items = () => page.locator("[role=menu] [role^=menuitem]").allTextContents()
const menu = async () => { await until(async () => (await page.locator("[role=menu]").count()) > 0, 4000); return items() }
try {
  await page.goto(B)
  const here = page.locator("[data-machines-panel] [data-machine=here]")
  const there = page.locator("[data-machines-panel] [data-machine=there]")
  check("the panel lists both machines", await until(async () => (await here.count()) > 0 && (await there.count()) > 0, 8000))

  await here.click(); await wait(200)
  check("this machine's menu is empty: no terminal button", (await page.locator("[role=menu]").count()) === 0)
  await here.click({ button: "right" }); await wait(200)
  check("its right-click is empty too", (await page.locator("[role=menu]").count()) === 0)

  await there.click()
  let got = await menu()
  check("another machine's menu: just Open its app", got.length === 1 && got[0].includes("Open its app") && !got.some((t) => t.includes("terminal")), got)
  await page.keyboard.press("Escape"); await wait(200)

  await there.click({ button: "right" })
  got = await menu()
  check("one menu, no terminal", (await page.locator("[role=menu]").count()) === 1 && got.length === 1 && got[0].includes("Open its app"), got)
  await page.keyboard.press("Escape"); await wait(200)

  await page.goto(`${B}#view/machines`)
  const card = page.locator("main [data-machine=there]").first()
  check("the view lists it", await until(async () => (await card.count()) > 0, 8000))
  await card.click({ button: "right" })
  got = await menu()
  check("the view's right-click: Open its app, no terminal", got.length === 1 && got[0].includes("Open its app"), got)
} finally {
  await browser.close()
  restore.forEach((f) => f())
}
await done()
