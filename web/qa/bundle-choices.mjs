// Choosing local layouts: Details' ticks, Changed and Reset, each layout's tweaks, Try, and a bundle's own plugin files.
// WRITES settings and bundles: throwaway servers only.
//   node web/qa/bundle-choices.mjs <base url> <vault path> [out dir]
// Paths: components/LayoutPicker.tsx, pages/Bundles.tsx, core/bundles.ts
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs"
import { ROOT, qa, until, wait } from "./lib/qa.mjs"

const { args: [B, VAULT, OUT = "/tmp/bundle-choices-shots/"], browser, check, watch, done } = await qa(import.meta.url)
mkdirSync(OUT, { recursive: true })
const json = (rel) => { try { return JSON.parse(readFileSync(`${VAULT}/${rel}`, "utf8")) } catch { return null } }
const api = async (method, path, body) => {
  const r = await fetch(`${B}/api/${path}`, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) })
  return r.json().catch(() => null)
}
const look = () => json(".union/appearance.json") ?? {}
const enabled = () => json(".union/plugins.json")?.enabled ?? []

for (const id of ["desk", "my-zen", "my-days", "days"]) await api("DELETE", `bundles/${id}`)
cpSync(`${ROOT}/tools/fixtures/bundles/days`, `${VAULT}/.union/bundles/days`, { recursive: true })
await api("POST", "bundles/research/apply", {})
rmSync(`${VAULT}/Example/Guide.md`, { force: true })

async function open(w, h, { mobile = false, dark = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? "dark" : "light", ...(mobile ? { isMobile: true, hasTouch: true } : {}) })
  return { ctx, page: watch(await ctx.newPage(), { label: `${w}${dark ? " dark" : ""}` }) }
}
const shot = async (page, name) => { await wait(600); await page.screenshot({ path: `${OUT}${name}.png` }) }
async function go(page, h = "settings") {
  await page.goto("about:blank")
  await page.goto(`${B}#${h}`)
  await until(() => page.locator("main").count(), 6000)
  if (h === "settings") {
    await until(() => page.locator("[data-layout-pick], [data-settings-list]").count(), 8000)
    if (!(await page.locator("[data-settings-section] [data-layout-pick]").count())) await page.locator("[data-settings-nav=appearance]").first().click()
    await until(() => page.locator("[data-layout-pick]").count() >= 3, 8000)
  }
  await wait(600)
}
const sheet = (page) => page.locator("dialog[open]")
async function tileMenu(page, id, item) {
  await page.locator(`[data-layout="${id}"]`).hover()
  await page.locator(`[data-layout-more="${id}"]`).click()
  await page.locator("[role=menu] [role=menuitem]", { hasText: item }).first().click()
}
const menuItems = async (page, id) => {
  await page.locator(`[data-layout="${id}"]`).hover()
  await page.locator(`[data-layout-more="${id}"]`).click()
  const items = await page.locator("[role=menu] [role=menuitem]").allInnerTexts()
  await page.keyboard.press("Escape")
  return items.map((x) => x.trim())
}
async function preview(page, id) {
  await tileMenu(page, id, "Details…")
  await until(() => sheet(page).locator(`[data-bundle-preview="${id}"] [data-change]`).count(), 8000)
}
const changed = (page, id) => page.locator(`[data-layout="${id}"] [data-layout-changed]`)
const current = (page) => page.locator('[data-layout-pick][aria-checked="true"]').evaluateAll((els) => els.map((e) => e.dataset.layoutPick))
const line = (page, id) => sheet(page).locator(`[data-change="${id}"]`)
const checked = async (page, id) => (await line(page, id).getAttribute("aria-checked")) === "true"
const toastWith = (page, text) => page.locator("[data-sonner-toast]", { hasText: text }).first()
const dismissAll = async (page) => { await page.mouse.move(5, 5); await page.waitForFunction(() => !document.querySelector("[data-sonner-toast]"), null, { timeout: 20_000 }).catch(() => {}) }
const overflow = (page) => page.evaluate(() => { const d = document.querySelector("dialog[open]") ?? document.documentElement; return d.scrollWidth - d.clientWidth })

const { ctx, page } = await open(1600, 900)

{
  await go(page)
  await preview(page, "zen")
  const pic = await sheet(page).locator('[data-bundle-picture] [data-layout-drawing="zen"]').boundingBox()
  check("Zen's Details: its picture is Settings' drawing, at the sheet's width (no screenshot)", !!pic && pic.width > 300 && !(await sheet(page).locator("img").count()), pic)
  const ids = await sheet(page).locator("[data-change]").evaluateAll((els) => els.map((e) => e.dataset.change))
  check("Zen's Details: a tick per change, all on", ids.length > 10 && ids.includes("plugin:note-composer") && ids.includes("appearance:tabBar") && ids.includes("panels") &&
    (await sheet(page).locator('[data-change][aria-checked="false"]').count()) === 0, ids)
  check("its guide is a line of its own, ticked", await sheet(page).locator('[data-bundle-guide][data-change^="file:"]').count() === 1)
  check("all on: Apply Zen, Try, no Save as", (await sheet(page).locator("[data-bundle-apply]").innerText()).includes("Apply Zen") && await sheet(page).locator("[data-bundle-try]").count() === 1 &&
    !(await sheet(page).locator("[data-bundle-fork]").count()))
  await line(page, "plugin:note-composer").click()
  await line(page, "appearance:tabBar").click()
  check("unticked, they're off", !(await checked(page, "plugin:note-composer")) && !(await checked(page, "appearance:tabBar")))
  check("then: Apply, Try, Save as My Zen, and how many are left out", (await sheet(page).locator("[data-bundle-apply]").innerText()).trim() === "Apply" &&
    (await sheet(page).locator("[data-bundle-fork]").innerText()).includes("Save as My Zen") && (await sheet(page).locator("[data-bundle-leaving]").innerText()).includes("Leaving out 2"))
  await shot(page, "sheet-ticks")
  await sheet(page).locator("[data-bundle-apply]").click()
  await until(() => toastWith(page, "Applied Zen").count(), 8000)
  await until(() => look().rails === false, 6000)
  check("applied without them: Zen's rails, but not its tab bar nor note composer", look().rails === false && look().tabBar !== false && enabled().includes("note-composer"), [look(), enabled()])
  check("and it's remembered with what it left out", JSON.stringify(json(".union/bundles/applied.json")?.skip?.sort()) === JSON.stringify(["appearance:tabBar", "plugin:note-composer"]), json(".union/bundles/applied.json"))
  await dismissAll(page)
  await go(page)
  check("its tile is the one in use, not Changed (what it left out doesn't count)", (await current(page)).join() === "zen" && !(await changed(page, "zen").count()), await current(page))
}

{
  await api("PATCH", "config/appearance", { lineNumbers: true })
  await go(page)
  await until(() => changed(page, "zen").count(), 6000)
  const tip = await changed(page, "zen").getAttribute("data-tip")
  check("changed since: a quiet Changed mark, what differs in its tip", (await changed(page, "zen").innerText()).trim() === "Changed" && /Line numbers/.test(tip), tip)
  await page.locator("[data-layout-picker]").screenshot({ path: `${OUT}tile-changed.png` })
  const items = await menuItems(page, "zen")
  check("its menu: Details, Reset, Save as new (a built-in: no Share nor Delete)", items.join() === "Details…,Reset,Save as new…", items)
  check("the other's menu: Details only", (await menuItems(page, "research")).join() === "Details…")
  await tileMenu(page, "zen", "Reset")
  await until(async () => !(await changed(page, "zen").count()), 8000)
  check("Reset: Zen as it comes, the mark gone", !look().lineNumbers && !(await changed(page, "zen").count()), look())
  await dismissAll(page)
  await api("PATCH", "config/appearance", { lineNumbers: true })
  await go(page)
  await until(() => changed(page, "zen").count(), 6000)
  await page.locator('[data-layout-pick="research"]').click()
  await until(() => toastWith(page, "Applied Research").count(), 8000)
  await until(async () => look().rails === true && (await current(page)).join() === "research", 8000)
  check("switching layouts applies Research's rails and tab bar", look().rails !== false && look().tabBar !== false && (await current(page)).join() === "research", look())
  await dismissAll(page)
  await page.locator('[data-layout-pick="zen"]').click()
  await until(() => look().rails === false && look().tabBar === false, 8000)
  check("back to Zen: its rails and tab bar again", look().rails === false && look().tabBar === false, look())
  await dismissAll(page)
  await tileMenu(page, "zen", "Reset")
  await until(() => !look().lineNumbers, 8000)
  check("Reset again: none kept", !look().lineNumbers)
  await dismissAll(page)
}

{
  await go(page)
  await preview(page, "days")
  const ids = await sheet(page).locator("[data-change]").evaluateAll((els) => els.map((e) => e.dataset.change))
  check("Days' Details: the plugins it turns on, each a line", ids.includes("plugin:calendar") && ids.includes("plugin:logs"), ids)
  check("Days keeps its plugin files local: no installs from a repository", !ids.some((x) => x.startsWith("install")))
  await line(page, "plugin:calendar").click()
  check("one left out is off", !(await checked(page, "plugin:calendar")) && (await checked(page, "plugin:logs")))
  await line(page, "plugin:calendar").scrollIntoViewIfNeeded()
  await shot(page, "sheet-plugin-off")
  await sheet(page).locator("[data-bundle-fork]").click()
  await until(() => sheet(page).locator('[data-bundle-preview="my-days"]').count(), 8000)
  const pj = json(".union/bundles/my-days/plugins.json")
  check("Save as My Days: saved without it, and its sheet is open", json(".union/bundles/my-days/bundle.json")?.name === "My Days" &&
    !(pj?.enabled ?? []).includes("calendar") && (pj?.enabled ?? []).includes("logs") && await toastWith(page, "Saved My Days").count() === 1, pj)
  await page.keyboard.press("Escape")
  await dismissAll(page)
}

{
  const before = JSON.stringify(look())
  await go(page)
  await preview(page, "research")
  await sheet(page).locator("[data-bundle-try]").click()
  await until(() => page.locator("[data-bundle-trial]").count(), 8000)
  check("Try: the bar says what's tried, no Applied toast", (await page.locator("[data-bundle-trial]").innerText()).includes("Trying Research") && !(await toastWith(page, "Applied").count()) &&
    json(".union/bundles/trial.json")?.bundle === "research")
  await shot(page, "trial-bar")
  await go(page, "")
  await until(() => page.locator("[data-bundle-trial]").count(), 6000)
  check("reloaded (another page): the bar is still there", await page.locator("[data-bundle-trial]").count() === 1)
  await shot(page, "trial-bar-note")
  await page.locator("[data-bundle-trial-revert]").click()
  await until(async () => !(await page.locator("[data-bundle-trial]").count()), 6000)
  check("Revert: the bar goes, the setup from before", JSON.stringify(look()) === before && !existsSync(`${VAULT}/.union/bundles/trial.json`), [JSON.parse(before), look()])
  await dismissAll(page)
  await go(page)
  await preview(page, "research")
  await sheet(page).locator("[data-bundle-try]").click()
  await until(() => page.locator("[data-bundle-trial]").count(), 8000)
  await page.locator("[data-bundle-trial-keep]").click()
  await until(async () => !(await page.locator("[data-bundle-trial]").count()), 6000)
  check("Keep: the bar goes, Research stays", !existsSync(`${VAULT}/.union/bundles/trial.json`) && json(".union/bundles/applied.json")?.bundle === "research" && look().rails !== false, look())
  await dismissAll(page)
}
await ctx.close()

{
  const { ctx: dc, page: dp } = await open(1600, 900, { dark: true })
  await go(dp)
  await dp.locator("[data-layout-picker]").screenshot({ path: `${OUT}dark-picker.png` })
  await go(dp, "settings/bundle/zen")
  await until(() => sheet(dp).locator('[data-bundle-preview="zen"] [data-change]').count(), 8000)
  await sheet(dp).locator('[data-change^="plugin:"]').first().click()
  await shot(dp, "dark-sheet-ticks")
  await dc.close()
  for (const dark of [false, true]) {
    const { ctx: pc, page: pp } = await open(390, 844, { mobile: true, dark })
    const name = dark ? "phone-dark" : "phone"
    await go(pp, "settings/bundle/zen")
    await until(() => sheet(pp).locator('[data-bundle-preview="zen"] [data-change]').count(), 8000)
    const h = await line(pp, "plugin:note-composer").evaluate((e) => e.getBoundingClientRect().height)
    check(`${name}: a tick's line is a finger's size`, h >= 44, h)
    await line(pp, "plugin:note-composer").click()
    check(`${name}: the sheet fits`, await overflow(pp) <= 0, await overflow(pp))
    await shot(pp, `${name}-sheet`)
    if (!dark) {
      await sheet(pp).locator("[data-bundle-try]").click()
      await until(() => pp.locator("[data-bundle-trial]").count(), 8000)
      const bar = await pp.locator("[data-bundle-trial]").boundingBox(), keep = await pp.locator("[data-bundle-trial-keep]").boundingBox()
      check(`${name}: the bar spans the width above the phone's bar, its buttons a finger's size`, bar.width >= 350 && bar.y + bar.height < 844 - 48 && keep.height >= 44, [bar, keep])
      await shot(pp, `${name}-trial`)
      await pp.locator("[data-bundle-trial-revert]").click()
      await until(async () => !(await pp.locator("[data-bundle-trial]").count()), 6000)
    }
    await pc.close()
  }
}
for (const id of ["my-zen", "my-days", "days"]) await api("DELETE", `bundles/${id}`)
await done()
