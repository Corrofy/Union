import { isObj } from "../../core/values.ts"

// Plugins that need a machine (a shell, other apps, the network as a server): off in the demo and refused if turned
// on, their backends left out of its bundle (vite.demo.config.ts).
export const MACHINE = ["terminal", "machines",
  "activity", "audio-recorder", "clipper", "calendar"]

/** Of those, the ones the demo still draws, with their preview's made-up data (`mockLive`, answered in the page:
 *  boot.ts); their backends are still left out. */
export const SHOWN = ["machines", "activity"]
/** What needs a machine and isn't drawn with made-up data: off in the demo. */
export const OFF = MACHINE.filter((id) => !SHOWN.includes(id))

export type PluginsJson = { disabled?: string[]; enabled?: string[] }
export { isObj }

/** What needs a machine stays off (but what's SHOWN): in the sandbox's setup, and in every bundle the visitor applies. */
export function machineOff(cfg: PluginsJson) {
  cfg.disabled = [...new Set([...(cfg.disabled ?? []), ...OFF])]
  cfg.enabled = (cfg.enabled ?? []).filter((id) => !OFF.includes(id))
  return cfg
}

/** Its sidebars without the panels of what needs a machine (an empty Terminals panel looks broken). */
export function panelsOff(cfg: Record<string, unknown>) {
  for (const side of ["left", "right", "collapsed"]) {
    if (Array.isArray(cfg[side])) cfg[side] = (cfg[side] as unknown[]).filter((k) => typeof k !== "string" || !OFF.includes(k.split(":")[0]))
  }
  return cfg
}

/** A bundle's files as the demo applies them: what needs a machine off, and the plugin folders it brings left out
 *  (they run code: the demo has only the app's built-in plugins, and asks before running any of theirs). `plugins`:
 *  its plugins.json as it came. */
export function fitForDemo(given: Record<string, unknown>) {
  const files = { ...given }
  const read = (rel: string) => { const v = files[rel]; try { return isObj(v) ? v : typeof v === "string" ? JSON.parse(v) : null } catch { return null } }
  const pj = read("plugins.json") as PluginsJson | null
  const code = new Map<string, string>()
  const folders = new Set<string>()
  for (const rel of Object.keys(files)) {
    const m = /^plugins\/([^/]+)\/manifest\.json$/.exec(rel)
    if (!m) continue
    const id = m[1], manifest = read(rel)
    folders.add(id)
    code.set(id, String(isObj(manifest) && typeof manifest.name === "string" ? manifest.name : id))
  }
  for (const rel of Object.keys(files)) {
    const id = /^plugins\/([^/]+)\//.exec(rel)?.[1]
    if (id && folders.has(id)) delete files[rel]
  }
  const sb = read("sidebars.json")
  if (sb) files["sidebars.json"] = JSON.stringify(panelsOff(sb), null, 2) + "\n"
  if (pj) {
    const out = machineOff(structuredClone(pj))
    out.enabled = out.enabled!.filter((id) => !code.has(id))
    files["plugins.json"] = JSON.stringify(out, null, 2) + "\n"
  }
  return { files, plugins: pj ?? {}, code: [...code.values()] }
}
