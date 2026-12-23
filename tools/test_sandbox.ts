// The sandbox (core/sandbox.ts): one note, copied from examples/vault, dated up to today, safe about what it replaces,
// and read by the app without a problem.   node tools/test_sandbox.ts (npm test)
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { check, exit, summary, tempDir } from "./test/lib.ts"
const t0 = Date.now()

const S = await import("../core/sandbox.ts")
const tmp = tempDir("union-sandbox-test-")
/** Every file under dir: path -> hash. */
function tree(dir: string) {
  const out: Record<string, string> = {}
  for (const f of (fs.readdirSync(dir, { recursive: true }) as string[]).sort()) {
    const p = path.join(dir, f)
    if (fs.statSync(p).isFile()) out[f.split(path.sep).join("/")] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex")
  }
  return out
}

// ---------- making it ----------
const today = "2027-03-17"
const A = path.join(tmp, "a"), B = path.join(tmp, "b")
const made = S.makeSandbox(A, today)
S.makeSandbox(B, today)
check("a new sandbox: the server's to mark its migrations done, not run them", S.newSandbox(A) && !fs.existsSync(path.join(A, ".union/migrations.json")))
fs.writeFileSync(path.join(B, ".union/migrations.json"), "{}")
check("...once opened, an old one; a vault that isn't one, never", !S.newSandbox(B) && !S.newSandbox(tmp))
fs.rmSync(path.join(B, ".union/migrations.json"))
check("sandbox: the same day makes the same files", JSON.stringify(tree(A)) === JSON.stringify(tree(B)))
check("sandbox: just the welcome note and its marker", made.files === 2 && Object.keys(tree(A)).join() === ".union/sandbox.json,Welcome.md", Object.keys(tree(A)))
const top = fs.readdirSync(A).filter((f) => !f.startsWith(".") && fs.statSync(path.join(A, f)).isDirectory())
check("sandbox: no example folders at the top", top.length === 0, top)
const t2 = tree(A)
S.makeSandbox(A, today)
check("sandbox: making it again replaces it the same way", JSON.stringify(tree(A)) === JSON.stringify(t2))

const shift = S.daysFrom(S.ANCHOR, today)
check("sandbox: a day in the sample moves with today", S.addDays(S.ANCHOR, shift) === today)
check("sandbox: a calendar's month moves by its middle day", S.shiftDates("month: 2026-09", 7) === "month: 2026-09" && S.shiftDates("month: 2026-09", 18) === "month: 2026-10")
check("sandbox: shiftDates leaves impossible dates alone", S.shiftDates("2026-02-30 and 2026-10-02", 1) === "2026-02-30 and 2026-10-03")
const tomorrow = path.join(tmp, "tomorrow")
S.makeSandbox(tomorrow, S.addDays(today, 1))
check("sandbox: the note doesn't change the next day", fs.readFileSync(path.join(A, "Welcome.md"), "utf8") === fs.readFileSync(path.join(tomorrow, "Welcome.md"), "utf8"))
const D = path.join(tmp, "d"), real = S.localToday()
S.makeSandbox(D, real)
const edited = fs.statSync(path.join(D, "Welcome.md")).mtime
check("sandbox: the note was edited no later than now", edited.getTime() <= Date.now(), edited)

// The folder it replaces: only a sandbox or an empty folder.
const mine = path.join(tmp, "mine")
fs.mkdirSync(mine)
fs.writeFileSync(path.join(mine, "Important.md"), "keep me")
let refused = false
try { S.makeSandbox(mine, today) } catch { refused = true }
check("sandbox: refuses a folder that isn't a sandbox", refused && fs.readFileSync(path.join(mine, "Important.md"), "utf8") === "keep me")
refused = false
try { S.makeSandbox(S.SAMPLE, today) } catch { refused = true }
check("sandbox: refuses the sample itself", refused)
check("sandbox: has its marker", S.isSandbox(A) && fs.existsSync(path.join(A, S.MARKER)))
check("sandbox: fresh today, stale tomorrow", !S.isStale(A, today) && S.isStale(A, S.addDays(today, 1)))
const marker = JSON.parse(fs.readFileSync(path.join(A, S.MARKER), "utf8"))
fs.writeFileSync(path.join(A, S.MARKER), JSON.stringify({ ...marker, sample: "older" }))
check("sandbox: stale when made from another sample (an app update)", S.isStale(A, today))
check("sandbox: a folder that isn't one is never stale", !S.isStale(mine, today))

// ---------- the app reads it ----------
const C = path.join(tmp, "c")
S.makeSandbox(C, S.localToday())
process.env.UNION_VAULT = C
process.env.UNION_LOCAL = path.join(tmp, "local")
const { open } = await import("../core/app.ts")
const { Text } = await import("../core/plugins.ts")
const { publicOf } = await import("../core/vault.ts")
const app = await open(C, { start: false })
type Any = any
async function api(method: string, p: string, body?: unknown): Promise<[number, Any]> {
  const [route, qs] = p.split("?")
  const parts = route.split("/").filter(Boolean).map(decodeURIComponent)
  const query: Record<string, string> = qs ? Object.fromEntries(qs.split("&").map((x) => x.split("=", 2).map(decodeURIComponent) as [string, string])) : {}
  await app.syncPlugins()
  const res = await app.run(method, parts, query, body ?? {})
  return [res.status, res.body instanceof Text ? res.body.text : publicOf(res.body)]
}
const onlyStillReading = (x: Any) => x.problems.length > 0 && x.problems.every((p: Any) => p.problem === "iCloud is still downloading it")
async function vaultOnceSlowReadsArrive() {
  let [, v] = await api("GET", "vault")
  for (const t0 = Date.now(); onlyStillReading(v) && Date.now() - t0 < 60_000;) { await new Promise((r) => setTimeout(r, 500)); [, v] = await api("GET", "vault") }
  return v
}
const v = await vaultOnceSlowReadsArrive()
check("sandbox: the app reads every file", v.problems.length === 0, v.problems)
const [code, welcome] = await api("GET", "render?path=Welcome.md")
check("sandbox: the one note renders and says how to begin", code === 200 && /Ctrl\+N/.test(String(welcome)), String(welcome).slice(0, 300))

await exit(summary("sandbox", t0))
