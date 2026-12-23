// The desktop app's command line. Electron owns switches such as --no-sandbox; these are Union's own flags and paths.
import path from "node:path"
import { FLAGS, HELP, isElectronSwitch, type Flag } from "./shell/cli-flags.mjs"

export type Launch = {
  paths: string[]
  vault: string | null
  newName: string | null
  daily: boolean
  search: string | null
  noRestore: boolean
  config: string | null
  verbose: boolean
  help: boolean
  version: boolean
  error: string | null
}

const BY_NAME = new Map<string, Flag>()
for (const f of FLAGS) {
  BY_NAME.set(f.name, f)
  if (f.short) BY_NAME.set(f.short, f)
}
const empty = (): Launch => ({ paths: [], vault: null, newName: null, daily: false, search: null, noRestore: false,
  config: null, verbose: false, help: false, version: false, error: null })

/** Parse a launch's argv. An unpackaged run's first argument is the app's folder, not a vault someone asked for. */
export function parseLaunch(argv: string[], packaged = true, cwd = process.cwd()): Launch {
  const out = empty()
  const full = argv.slice(packaged ? 1 : 2)
  const dash = full.indexOf("--")
  const args = dash < 0 ? full : full.slice(0, dash)
  const paths = dash < 0 ? [] : full.slice(dash + 1)
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    const at = a.indexOf("=")
    const name = at > 0 ? a.slice(0, at) : a
    const flag = BY_NAME.get(name)
    if (flag?.arg) {
      const value = at > 0 ? a.slice(at + 1) : args[i + 1]
      if (!value || (at < 0 && value.startsWith("-"))) { out.error = `${flag.name} needs a value`; return out }
      if (at < 0) i++
      const abs = path.resolve(cwd, value)
      if (flag.name === "--vault") out.vault = abs
      else if (flag.name === "--new") out.newName = value
      else if (flag.name === "--search") out.search = value
      else out.config = abs
    } else if (flag) {
      if (flag.name === "--daily") out.daily = true
      else if (flag.name === "--no-restore") out.noRestore = true
      else if (flag.name === "--verbose") out.verbose = true
      else if (flag.name === "--help") out.help = true
      else out.version = true
    } else if (!a.startsWith("-")) out.paths.push(path.resolve(cwd, a))
    else if (!isElectronSwitch(a)) { out.error = `unknown flag ${a} (union --help lists them)`; return out }
  }
  out.paths.push(...paths.map((a) => path.resolve(cwd, a)))
  return out
}

export function usage(name = "union"): string {
  return HELP.replace(/^Usage: union /, `Usage: ${name} `)
}
