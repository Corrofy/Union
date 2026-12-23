// Imported first (main.ts): the app opened from a terminal runs as if opened from the Dock, else its terminals
// would inherit that session's variables.
import { asFromDock } from "../core/sessionenv.ts"
import { logger } from "../core/log.ts"

const log = logger("desktop")

const dropped = asFromDock(process.env)
if (dropped.length) log.info(`opened from a terminal: left out ${dropped.join(", ")}`)
