// Kept build/preflight helpers from core/update/store.ts.
import fs from "node:fs"
import path from "node:path"
import { check, exit, summary, tempDir } from "./test/lib.ts"
import { execIn, mainCompiles, serverBoots, stopRuns, writable } from "../core/update/store.ts"

const t0 = Date.now()
const tmp = tempDir("union-store-test-")

check("execIn runs commands", (await execIn(process.execPath, ["-e", "process.stdout.write('ok')"], { cwd: tmp })).trim() === "ok")
check("stopRuns returns count", stopRuns() >= 0)

const dir = path.join(tmp, "dir")
fs.mkdirSync(path.join(dir, "nested"), { recursive: true })
fs.writeFileSync(path.join(dir, "nested", "f.txt"), "x")
writable(dir, false)
let wrote = false
try { fs.writeFileSync(path.join(dir, "nested", "f.txt"), "y"); wrote = true } catch {}
writable(dir, true)
fs.writeFileSync(path.join(dir, "nested", "f.txt"), "y")
check("writable toggles write permission", !wrote && fs.readFileSync(path.join(dir, "nested", "f.txt"), "utf8") === "y")

check("serverBoots step shape", serverBoots.name === "server boots" && typeof serverBoots.run === "function")
check("mainCompiles step shape", mainCompiles.name === "main's compile cache" && typeof mainCompiles.run === "function")

fs.rmSync(tmp, { recursive: true, force: true })
await exit(summary("store", t0))
