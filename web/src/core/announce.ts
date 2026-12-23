// Live regions are made empty at load: a screen reader often skips one added together with its text.
const regions = new Map<"polite" | "assertive", HTMLElement>()
if (typeof document !== "undefined") {
  for (const live of ["polite", "assertive"] as const) {
    const el = document.createElement("div")
    el.setAttribute("aria-live", live)
    el.setAttribute("aria-atomic", "false")
    el.setAttribute("aria-relevant", "additions")
    el.dataset.announce = live
    el.className = "sr-only"
    document.body.append(el)
    regions.set(live, el)
  }
}

const recent = new Map<string, number>()

/** Say `text` to a screen reader: politely, after what it's reading, or `assertive` (an error) at once. The same line
 *  again within 2 s (one change heard by two tabs) is said once. */
export function announce(text: string, opts: { assertive?: boolean } = {}) {
  const region = regions.get(opts.assertive ? "assertive" : "polite"), line = text.trim()
  const now = Date.now()
  if (!region || !line || now - (recent.get(line) ?? -Infinity) < 2000) return
  recent.set(line, now)
  for (const [k, at] of recent) if (now - at > 2000) recent.delete(k)
  const p = document.createElement("p")
  p.textContent = line
  region.append(p)
  setTimeout(() => p.remove(), 7000)
}
