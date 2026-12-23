// The app's bundles, copied under `dir` (UNION_BUNDLES): the plugin files they ship are what applying them installs.
import fs from "node:fs"
import path from "node:path"

export function officialBundles(dir: string): string {
  const out = path.join(dir, "bundles")
  if (!fs.existsSync(out)) fs.cpSync(path.join(import.meta.dirname, "..", "..", "bundles"), out, { recursive: true })
  return out
}
