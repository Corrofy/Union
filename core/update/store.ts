import { execFile, spawn, type ChildProcess } from "node:child_process"
import fs from "node:fs"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import { codeCacheDir } from "../codecache.ts"
import { atExit } from "../exit.ts"

const exec = promisify(execFile)
const MINUTE = 60_000

export type Exec = (cmd: string, args: string[], o: { cwd: string; env?: NodeJS.ProcessEnv; timeout?: number }) => Promise<string>

const running = new Set<ChildProcess>()
const tracked = <C extends ChildProcess>(c: C) => { running.add(c); c.once("exit", () => running.delete(c)); return c }
export function stopRuns(signal: NodeJS.Signals = "SIGTERM") {
  for (const c of running) c.kill(signal)
  return running.size
}
atExit(() => stopRuns("SIGKILL"))

export const execIn: Exec = async (cmd, args, o) => {
  try {
    const run = exec(cmd, args, { cwd: o.cwd, env: o.env ?? process.env, timeout: o.timeout ?? 30 * MINUTE, maxBuffer: 64 << 20 })
    tracked(run.child)
    return (await run).stdout
  } catch (e) {
    const x = e as { stdout?: string; stderr?: string; message: string }
    const all = `${x.stdout ?? ""}\n${x.stderr ?? ""}`.split("\n").map((l) => l.replace(/\x1b\[[0-9;]*m/g, "").trim()).filter(Boolean)
    const errors = all.filter((l) => /\berror\b|\bERR!|failed|FAIL\b/i.test(l))
    throw new Error((errors.length ? errors : all).slice(-3).join(" ").slice(0, 500) || x.message, { cause: e })
  }
}

export type StepCtx = { root: string; store: string; helpers: string; node: string; env: NodeJS.ProcessEnv; exec: Exec }
export type Step = { name: string; run: (c: StepCtx) => Promise<void> }

const freePort = () => new Promise<number>((resolve, reject) => {
  const srv = net.createServer().listen(0, "127.0.0.1", () => { const p = (srv.address() as net.AddressInfo).port; srv.close(() => resolve(p)) })
  srv.on("error", reject)
})

export const serverBoots: Step = {
  name: "server boots",
  async run(c) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "union-preflight-"))
    try {
      const vault = path.join(tmp, "vault"), port = await freePort()
      await c.exec(c.node, [path.join(c.root, "bin", "vau"), "sandbox", vault], { cwd: c.root, env: c.env, timeout: 2 * MINUTE })
      const server = tracked(spawn(c.node, [path.join(c.root, "server.ts")], { cwd: c.root, stdio: ["ignore", "ignore", "pipe"],
        env: { ...c.env, PORT: String(port), HOST: "127.0.0.1", UNION_VAULT: vault, UNION_LOCAL: path.join(tmp, "local"), UNION_QUIET: "1",
          NODE_COMPILE_CACHE: codeCacheDir(c.root), NODE_COMPILE_CACHE_PORTABLE: "1" } }))
      let said = ""
      server.stderr.on("data", (b) => { said = (said + b).slice(-2000) })
      try {
        for (let i = 0; i < 240; i++) {
          if (server.exitCode !== null) break
          if (await fetch(`http://127.0.0.1:${port}/api/state`).then((r) => r.ok, () => false)) return
          await new Promise((r) => setTimeout(r, 250))
        }
        throw new Error(`its server didn't answer${said ? `: ${said.trim().split("\n").slice(-3).join(" ")}` : ""}`)
      } finally {
        const gone = new Promise((r) => server.exitCode !== null ? r(null) : server.once("exit", r))
        server.kill("SIGTERM")
        await Promise.race([gone, new Promise((r) => setTimeout(r, 10_000))])
        if (server.exitCode === null) server.kill("SIGKILL")
      }
    } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) }
  },
}

const MAIN_FILL = "tools/compilefill.mjs"
export const mainCompiles: Step = {
  name: "main's compile cache",
  run: async (c) => {
    if (!fs.existsSync(path.join(c.root, MAIN_FILL))) return
    await c.exec(c.node, [MAIN_FILL], { cwd: c.root, env: { ...c.env, NODE_COMPILE_CACHE: codeCacheDir(c.root), NODE_COMPILE_CACHE_PORTABLE: "1" } })
  },
}

export function writable(dir: string, on: boolean) {
  const walk = (p: string) => {
    let st: fs.Stats
    try { st = fs.lstatSync(p) } catch { return }
    if (st.isSymbolicLink()) return
    if (st.isDirectory()) for (const n of fs.readdirSync(p)) walk(path.join(p, n))
    try { fs.chmodSync(p, on ? st.mode | 0o200 : st.mode & ~0o222) } catch {}
  }
  if (fs.existsSync(dir)) walk(dir)
}
