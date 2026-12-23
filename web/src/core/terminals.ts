import { openView } from "@/core/files"
import { newTerminalId } from "../../../core/terminalids.ts"

const minted = new Map<string, number>()
const bare = (id: string) => id.replace(/@.*$/, "").split("-").pop() ?? ""
/** A new terminal session id. `asked`: when the user asked for it (performance.now()). */
export function terminalId(asked = performance.now()) {
  const id = newTerminalId()
  minted.set(id, asked)
  return id
}
/** When the user asked for terminal `id`, if this page made it (for its opening's span). */
export const askedAt = (id: string) => minted.get(bare(id))
/** Whether this page made terminal `id` just now, so its tab may start it; a tab put back only attaches. */
export const mintedHere = (id: string) => minted.has(bare(id))

/** Open a terminal in a new tab here, in the vault's folder. */
export async function openTerminal() {
  const asked = performance.now()
  return openView(`terminal/${terminalId(asked)}`, { newTab: true })
}

/** Account labels for terminal sessions: this fork's plain terminals have no accounts. */
export const useAccountNames = () => (_name: string, _machine?: string | null, _profile?: string | null) => ""
