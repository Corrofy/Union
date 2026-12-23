import path from "node:path"
import type { WebSocket } from "ws"
import { Plugin, runtimeDir } from "../../../core/plugins.ts"
import { backendName, limits, type Backend, type Cell, type Link } from "./backend.ts"
import { defaultShell, kindOf } from "./shells.ts"

export const plugin = new Plugin(import.meta.url)

export const scrollback = () => clamp(plugin.settings().scrollback, 100, 1_000_000, 10_000)
limits.scrollback = scrollback
export const WIN = process.platform === "win32"

export type Session = {
  id: string
  backend: Backend
  link: Link
  clients: Set<WebSocket>
  started: number
  pending: Set<WebSocket>
  opened?: string
  queued: string
  owed: Map<WebSocket, number>
  acks: Set<WebSocket>
  cell?: Cell
  held: boolean
  stall?: ReturnType<typeof setTimeout>
  unwatched?: ReturnType<typeof setTimeout>
}

export const sessions = new Map<string, Session>()

export const shell = () => defaultShell(String(plugin.settings().shell ?? ""))
export const sameShell = (sh: string) => (kindOf(sh) === "cmd" ? null : sh)

export const NAME = backendName(Number(process.env.PORT) || 0)
export const TMP = path.join(runtimeDir(), "union-terminal")
export const UPLOADS = path.join(TMP, "uploads")
export const UPLOADS_KEPT = 30 * 86_400_000

export const TERMINAL_ID = /^[\w-]{1,64}$/

export const clamp = (n: unknown, lo: number, hi: number, dflt: number) => {
  const v = Math.trunc(Number(n))
  return Number.isFinite(v) && v > 0 ? Math.min(hi, Math.max(lo, v)) : dflt
}
