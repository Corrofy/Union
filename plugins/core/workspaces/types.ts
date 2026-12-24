import type { Moves } from "./order"

declare module "@union" {
  interface PluginState {
    workspaces?: unknown[]
    workspaceMoves?: Moves
  }
}
