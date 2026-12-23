// The shell reads these before it names the app, picks a code root or opens a window. Node and Electron's own only.
import path from "node:path"
import { FLAGS, HELP, isElectronSwitch } from "./cli-flags.mjs"

export { HELP }

const BY_NAME = new Set(FLAGS.flatMap((f) => [f.name, ...(f.short ? [f.short] : [])]))
const TAKES_VALUE = new Set(FLAGS.filter((f) => f.arg).map((f) => f.name))

/** Only what boot.mjs needs before Electron's app is ready; the main process parses the rest (electron/cli.ts).
 *  A packaged app's argv has no app path: its first argument is the first flag or path. */
export function shellArgs(argv = process.argv, cwd = process.cwd(), packaged = false) {
  const out = { config: null, help: false, version: false, verbose: false, error: null }
  const full = argv.slice(packaged ? 1 : 2), dash = full.indexOf("--")
  for (let i = 0; i < (dash < 0 ? full.length : dash); i++) {
    const a = full[i], at = a.indexOf("="), name = at > 0 ? a.slice(0, at) : a
    if (TAKES_VALUE.has(name)) {
      const value = at > 0 ? a.slice(at + 1) : full[i + 1]
      if (!value || (at < 0 && value.startsWith("-"))) { out.error = `${name} needs a value`; return out }
      if (at < 0) i++
      if (name === "--config") out.config = path.resolve(cwd, value)
    } else if (name === "--help" || name === "-h") out.help = true
    else if (name === "--version" || name === "-V") out.version = true
    else if (name === "--verbose" || name === "-v") out.verbose = true
    else if (name.startsWith("-") && !BY_NAME.has(name) && !isElectronSwitch(name)) { out.error = `unknown flag ${name} (union --help lists them)`; return out }
  }
  return out
}
