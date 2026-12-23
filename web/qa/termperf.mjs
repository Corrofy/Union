// Shell terminal latency: input to the first screen of a new shell, a typed command's output, and a tab picked again,
// split by stage. Starts shells and opens tabs: throwaway server only. Compare builds alternately: load is noisy.
//   node web/qa/termperf.mjs <base url> [runs]
import { palette, qa } from "./lib/qa.mjs"
const { args: [B, RUNS = "3"], browser } = await qa(import.meta.url)
// The shell's prompt comes from the user's startup files; the default here ends in this glyph.
const prompt = /➤|[$%#]\s*$/m
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.addInitScript(() => {
  window.__input = 0
  for (const ev of ["keydown", "pointerdown"]) addEventListener(ev, () => { window.__input = performance.now() }, true)
  window.__ws = []
  const W = window.WebSocket
  window.WebSocket = class extends W {
    constructor(url, p) {
      super(url, p)
      if (!/\/api\/terminal\//.test(url)) return
      const r = { url: String(url).replace(/.*\/api\/terminal\//, "").replace(/\?.*/, ""), created: performance.now() }
      window.__ws.push(r)
      this.addEventListener("open", () => { r.open = performance.now() })
      this.addEventListener("message", (e) => {
        if (typeof e.data === "string") r.attached ??= performance.now()
        else { r.firstData ??= performance.now(); r.bytes = (r.bytes || 0) + (e.data.byteLength || e.data.size || 0) }
      })
    }
  }
})
const page = await ctx.newPage()
page.on("pageerror", (e) => console.error("pageerror", String(e)))
await page.goto(B)
await page.waitForSelector("#main-scroll", { timeout: 15000 })

/** Waits in the page (rAF) until the terminal's rows match `re`; ms since the last input event, plus the socket's steps. */
const until = (re, ms = 20000) => page.evaluate(({ src, ms }) => new Promise((resolve) => {
  const re = new RegExp(src), t0 = window.__input, end = performance.now() + ms
  let chunk = null, first = null
  const step = () => {
    const rows = document.querySelector("[data-terminal]")
    if (rows && chunk == null) chunk = performance.now() - t0
    const text = !rows ? "" : rows.terminalText ? rows.terminalText() : [...rows.children].map((d) => d.textContent).join("\n")
    if (text.trim() && first == null) first = performance.now() - t0
    if (re.test(text) || performance.now() > end) {
      const w = window.__ws.at(-1)
      const rel = (k) => (w && w[k] != null && w.created >= t0 - 5 ? Math.round(w[k] - t0) : null)
      return resolve({ total: Math.round(performance.now() - t0), timedOut: !re.test(text), xterm: Math.round(chunk ?? -1), text: Math.round(first ?? -1),
        ws: rel("created"), open: rel("open"), attached: rel("attached"), firstData: rel("firstData"), bytes: w?.bytes })
    }
    requestAnimationFrame(step)
  }
  step()
}), { src: re.source, ms })

const rows = []
const ids = []
for (let i = 0; i < Number(RUNS); i++) {
  await page.keyboard.press("Control+Backquote")
  const r = await until(prompt)
  rows.push({ step: `new shell ${i + 1}`, ...r })
  const id = await page.evaluate(() => window.__ws.at(-1).url)
  ids.push(id)
  await page.locator(`[data-terminal="${id}"] [data-term]`).last().click()
  await page.keyboard.type(`clear; echo MARK-${i}`); await page.keyboard.press("Enter")
  rows.push({ step: `echo in shell ${i + 1}`, ...(await until(new RegExp(`MARK-${i}`))) })
}
// Switch from the Terminals view: the tab comes back (a new xterm, a new socket, the replay).
for (let round = 0; round < 2; round++) for (let i = 0; i < ids.length; i++) {
  await palette(page, "Open terminals in a tab")
  await page.locator(`[data-session="${ids[i]}"]:visible`).first().click()
  rows.push({ step: `switch to shell ${i + 1}`, ...(await until(new RegExp(`MARK-${i}`))) })
}
console.table(rows.map(({ id, ...r }) => r))
await browser.close()
