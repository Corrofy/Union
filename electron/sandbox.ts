// Where a throwaway test vault lives on this computer, and how an old one is refreshed at launch.
import { app } from "electron"
import path from "node:path"
const core = () => import("../core/sandbox.ts")

/** Where the throwaway vault lives: this computer's, never in a vault the user chose. */
export const sandboxPath = () => path.join(app.getPath("userData"), "Sandbox")

/** At launch, before the vaults open last time reopen: a throwaway vault from another day or an older sample (the app
 *  was updated) is made again, so it never comes back as it was. True when it was. */
export async function refreshSandbox(p: string) {
  if (p !== sandboxPath()) return false
  const { isStale, makeSandbox } = await core()
  if (!isStale(p)) return false
  makeSandbox(p)
  return true
}
