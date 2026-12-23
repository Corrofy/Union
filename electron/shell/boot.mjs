// The desktop app's entry (package.json main): the shell. It sets the app's identity and imports the app's code entry.
// Node's and Electron's own only.
import { app } from "electron"
import fs from "node:fs"
import module from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { HELP, shellArgs } from "./args.mjs"
import { ownCompileCache } from "./compilecache.mjs"

const args = shellArgs(process.argv, process.cwd(), app.isPackaged)
if (args.error) { process.stderr.write(`union: ${args.error}\n\n${HELP}`); app.exit(2) }
else if (args.help) { process.stdout.write(HELP); app.exit(0) }
else if (args.version) { process.stdout.write(`${JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "..", "package.json"), "utf8")).version}\n`); app.exit(0) }
else {
  if (args.config) process.env.UNION_USER_DATA = args.config
  if (args.verbose) process.env.UNION_VERBOSE = "1"

  const bundle = path.resolve(import.meta.dirname, "..", "..")
  let shell = {}
  try { const s = JSON.parse(fs.readFileSync(path.join(bundle, "electron", "shell.json"), "utf8")); if (s && typeof s === "object" && !Array.isArray(s)) shell = s } catch {}
  app.setName(shell.productName ?? "Union")
  if (process.env.UNION_USER_DATA) app.setPath("userData", path.resolve(process.env.UNION_USER_DATA))
  const userData = app.getPath("userData")

  module.enableCompileCache?.({ directory: ownCompileCache(bundle) ?? path.join(userData, "compile-cache"), portable: true })
  process.env.UNION_VAU_ENTRY = path.join(bundle, "electron", "shell", "vau.mjs")

  globalThis.unionShell = {
    root: bundle, bundleRoot: bundle, shell, from: app.isPackaged ? "bundle" : "checkout",
    ready() {},
    failed() { return false },
    events: () => [],
  }

  try {
    await import(pathToFileURL(path.join(bundle, "electron", "boot.ts")).href)
  } catch (e) {
    console.error(`union: ${bundle}: its code didn't load: ${e instanceof Error ? e.message : String(e)}`, e)
    app.exit(1)
  }
}
