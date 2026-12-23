// What the first window doesn't wait for: main.ts imports it once one is made; calls from before wait (rest.ts).
import { app } from "electron"
import module from "node:module"
import "./browser/index.ts"
import { setServerSink } from "./browser/engine.ts"
import { unloadPages } from "./web.ts"
import { stopApps } from "./apps.ts"
import { buildMenu } from "./vaultlist.ts"
import { desktopEvent, wins } from "./servers.ts"
import { shellReady } from "./shellready.ts"
import "./appmenu.ts"
import "./handlers.ts"

export { webWindow } from "./web.ts"
export { appsWindow } from "./apps.ts"
export { serverCall } from "./browser/engine.ts"

// Sites save their sign-ins as their pages unload.
let unloaded = false
export const unloadedAll = () => unloaded
export const unloadOnce = () => (unloaded ? Promise.resolve()
  : Promise.race([unloadPages(), new Promise((done) => setTimeout(done, 5000))]).finally(() => { unloaded = true }))

setServerSink((win, name, data) => { for (const w of wins.values()) if (w.win === win) desktopEvent(w, name, data) })
app.on("will-quit", () => { stopApps() })

export function startRest(_withHelper: boolean) {
  buildMenu()
}

export function launchDone() {
  setTimeout(() => { if (!wins.size) shellReady(null) }, 20_000)
  setTimeout(() => module.flushCompileCache?.(), 3000)
}
