import { plugin } from "./shared.ts"
import "./backends.ts"
import "./start.ts"
import "./list.ts"
import "./routes.ts"
import { terminalOps } from "./ops.ts"

export { plugin, TERMINAL_ID } from "./shared.ts"

terminalOps(plugin)
