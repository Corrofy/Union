// The Plugins library (pages/Plugins.tsx): its local sections, Filter and search, a plugin's sheet; light and dark,
// desktop and phone. Reads only: no directory, no installs.
//   node web/qa/pluginlibrary.mjs <base url> [out dir]
// Paths: pages/Plugins.tsx, core/brief.ts
import { mkdirSync } from "node:fs"
import { pluginsFilter, qa, until, wait } from "./lib/qa.mjs"

const { args: [B, OUT = "/tmp/pluginlibrary-shots/"], browser, check, watch, done } = await qa(import.meta.url)
mkdirSync(OUT, { recursive: true })
const rows = (page) => page.locator("[data-plugin-row]").evaluateAll((els) => els.map((e) => e.dataset.pluginRow))
const onOff = (page) => page.locator("[data-plugin-row]").evaluateAll((els) => els.map((e) =>
  e.parentElement.querySelector("[role=switch]")?.getAttribute("aria-checked") === "true"))
const onFirst = (states) => states.every((on, i) => !i || states[i - 1] || !on)

for (const colorScheme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme })
  const page = watch(await ctx.newPage(), { label: colorScheme })
  await page.goto(`${B}#plugins`)
  await until(() => page.locator("[data-plugin-category] [data-plugin-row]").count(), 10000)
  await wait(800)
  await page.screenshot({ path: `${OUT}plugins-${colorScheme}.png` })
  if (colorScheme === "light") {
    const all = await rows(page)
    check("the library lists local plugins by category, with the core's own", all.length >= 10 &&
      (await page.locator("[data-plugin-category]").count()) >= 2 && all.includes("activity"), all)
    check("nothing from the retired agents or AI tools is a row", !["ai-import", "token-count", "claude-code", "codex", "cursor", "hermes"].some((id) => all.includes(id)), all)
    check("every row says what it does", (await page.locator("[data-plugin-blurb]").count()) >= all.length - 2,
      [await page.locator("[data-plugin-blurb]").count(), all.length])
    check("each section: on ones first", onFirst(await onOff(page)), await onOff(page))
    check("Filter and the search sit above the list, beside Settings' menu", await page.locator("[data-plugins-filter]").isVisible() &&
      await page.locator("[data-plugins-search] input").isVisible() && await page.locator("[data-settings-list]").count() === 1 &&
      !(await page.locator("[data-plugins-active]").count()))

    await pluginsFilter(page, "On")
    check("On: every row on", await until(async () => { const l = await onOff(page); return l.length > 0 && l.every(Boolean) }, 4000), await onOff(page))
    await pluginsFilter(page, "Off")
    check("Off: every row off", await until(async () => { const l = await onOff(page); return l.length > 0 && l.every((on) => !on) }, 4000), await onOff(page))
    check("both as chips, with the count", (await page.locator("[data-plugins-chip]").evaluateAll((els) => els.map((e) => e.dataset.pluginsChip))).join() === "status" &&
      /^\d+ plugins?$/.test(await page.locator("[data-plugins-count]").innerText()))
    await page.screenshot({ path: `${OUT}plugins-filtered.png` })
    await page.locator("[data-plugins-clear]").click()
    check("Clear all: no chips, every section", await until(async () => !(await page.locator("[data-plugins-active]").count()) &&
      (await page.locator("[data-plugin-category]").count()) >= 2, 4000))

    await page.locator("[data-plugins-search] input").fill("nothing called this")
    check("a search with no match says so", await until(() => page.locator("[data-plugins-empty]").count(), 4000))
    await page.locator("[data-plugins-search] input").fill("calendar")
    check("a search finds a plugin by name", await until(async () => (await rows(page)).includes("calendar"), 4000), await rows(page))
    await page.locator("[data-plugins-search] input").fill("")

    await page.locator('[data-plugin-row="activity"]').click({ force: true })
    check("a row opens its sheet, with its name and settings", !!(await until(() => page.locator("dialog[open] [data-plugin-head]").count(), 4000)) &&
      await page.locator("dialog[open] [data-plugin-head]").innerText().then((s) => /Activity/.test(s)))
    await page.screenshot({ path: `${OUT}plugins-sheet.png` })
    await page.keyboard.press("Escape")
    check("Escape closes it", await until(async () => !(await page.locator("dialog[open]").count()), 4000))
    await page.locator("[data-plugins-search] input").fill("")
  }
  await ctx.close()
}

const narrow = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const pp = watch(await narrow.newPage(), { label: "phone" })
await pp.goto(`${B}#plugins`)
await until(() => pp.locator("[data-plugin-row]").count(), 10000)
check("phone: Filter, no rail", await pp.locator("[data-plugins-filter]").isVisible() && !(await pp.locator("[data-rail]").count()))
const over = await pp.evaluate(() => document.documentElement.scrollWidth - innerWidth)
check("phone: nothing overflows", over <= 0, over)
await pp.screenshot({ path: `${OUT}plugins-phone.png` })
await done()
