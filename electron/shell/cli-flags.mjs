// The one list of Union's own command-line flags. The early shell, the main process and the Guides table all read it.
/**
 * @typedef {{ name: string, arg?: string, short?: string, detail: string }} Flag
 */

/** @type {Flag[]} */
export const FLAGS = [
  { name: "--vault", arg: "<dir>", detail: "open or create a vault at <dir>" },
  { name: "--new", arg: "<name>", detail: "create a note in the current vault" },
  { name: "--daily", detail: "open today's daily note" },
  { name: "--search", arg: "<text>", detail: "open search with <text> prefilled" },
  { name: "--no-restore", detail: "start without restoring the previous session" },
  { name: "--config", arg: "<dir>", detail: "use a different configuration directory" },
  { name: "--verbose", short: "-v", detail: "print debug logs to the terminal" },
  { name: "--help", short: "-h", detail: "show this help" },
  { name: "--version", short: "-V", detail: "show the version" },
]

const labelOf = (/** @type {Flag} */ f) => `${f.name}${f.arg ? ` ${f.arg}` : ""}${f.short ? `, ${f.short}` : ""}`
export const HELP = `Usage: union [flags] [path ...]

Open a file or a vault folder. Several paths may be given.
Use -- before a path beginning with a dash.

${FLAGS.map((f) => `  ${labelOf(f).padEnd(18)}${f.detail}`).join("\n")}
`

/** Electron and Node keep their own switches in argv. Union must not mistake one for a bad flag. */
const SWITCH = /^--(?:no-|disable-|enable-|inspect|remote-debugging|ozone-|v8-|trace-|force-|user-data-dir=|password-store=|use-mock-keychain|js-flags=|app=|lang=|require=|nolazy$|allow-|autoplay-policy=|disable-gpu$|disable-dev-shm-usage$)/
/** @param {string} name */
export const isElectronSwitch = (name) => name === "-r" || SWITCH.test(name)
