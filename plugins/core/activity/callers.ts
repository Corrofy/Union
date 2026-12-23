import { execFile } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { processTable, type Proc, type RequestStart } from "../../../core/plugins.ts"
import type { Actor } from "./model.ts"

type Caller = { name: string }
const run = (cmd: string, args: string[]) => new Promise<string>((resolve) =>
  execFile(cmd, args, { timeout: 3000, maxBuffer: 4 << 20 }, (_e, out) => resolve(String(out ?? ""))))

type Table = Map<number, Proc>
const processes = (fresh = false) => processTable(fresh ? 0 : 2000)

const byPort = new Map<number, [number, Caller | null]>(), byPid = new Map<number, [number, Caller | null]>()
const CALLER_TTL = 10_000
const cached = (m: Map<number, [number, Caller | null]>, k: number) => { const hit = m.get(k); return hit && Date.now() - hit[0] < CALLER_TTL ? hit : null }
function remember(m: Map<number, [number, Caller | null]>, k: number, c: Caller | null) {
  m.set(k, [Date.now(), c])
  if (m.size > 200) for (const [key, [at]] of m) if (Date.now() - at >= CALLER_TTL) m.delete(key)
  return c
}

export async function lookup(port: number): Promise<Caller | null> {
  const known = cached(byPort, port)
  if (known) return known[1]
  // A quick caller (curl) is gone by the time it's answered. Linux has iproute2's ss by default, lsof often not.
  let [sockets, table] = await Promise.all([process.platform === "linux"
    ? run("ss", ["-Htnp", "state", "established", `( sport = :${port} )`])
    : process.platform === "win32" ? run("netstat", ["-ano", "-p", "TCP"])
    : run(fs.existsSync("/usr/sbin/lsof") ? "/usr/sbin/lsof" : "lsof", ["-nP", "-a", `-iTCP:${port}`, "-sTCP:ESTABLISHED", "-Fp"]), processes()])
  const pids = (process.platform === "linux" ? [...sockets.matchAll(/pid=(\d+)/g)].map((m) => Number(m[1]))
    : process.platform === "win32" ? [...sockets.matchAll(new RegExp(`^\\s*TCP\\s+\\S+:${port}\\s+\\S+:${process.env.PORT || 8793}\\s+ESTABLISHED\\s+(\\d+)`, "gm"))].map((m) => Number(m[1]))
    : sockets.split("\n").filter((l) => l.startsWith("p")).map((l) => Number(l.slice(1)))).filter((p) => p && p !== process.pid)
  let pid = pids[0]
  if (pid) {
    const seen = cached(byPid, pid)
    if (seen) return remember(byPort, port, seen[1])
    if (!table.has(pid)) table = await processes(true)
  } else {
    // tmux's command lines carry the server's address too: only an API URL names a caller.
    const self = new RegExp(`(localhost|127\\.0\\.0\\.1|\\[::1\\]):${process.env.PORT || 8793}/api/`)
    const newest = (t: Table) => [...t].filter(([p, x]) => p !== process.pid && self.test(x.args)).map(([p]) => p).sort((a, b) => b - a)[0]
    pid = newest(table)
    if (!pid) pid = newest(table = await processes(true))
  }
  if (!pid || !table.has(pid)) return null
  return remember(byPort, port, remember(byPid, pid, name(pid, table)))
}

function name(pid: number, table: Table): Caller | null {
  const first = table.get(pid)?.args ?? ""
  const prog = path.basename(first.split(/\s+/)[0] || "")
  if (/(^|\/)vau(\s|$)|core\/cli\.ts/.test(first)) return { name: "vau CLI" }
  return prog ? { name: prog } : null
}

const loopback = (a: string) => a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1"

export function whoFrom(s: RequestStart): { actor: Actor; lookup: boolean } {
  const c = s.client ?? ""
  if (c.startsWith("app")) return { actor: { kind: "you", name: "You", device: c.split("/")[1] || "web" }, lookup: false }
  if (c === "cli") return { actor: { kind: "cli", name: "vau CLI" }, lookup: loopback(s.remote) }
  if (/^Mozilla\//.test(s.ua)) return { actor: { kind: "you", name: "You", device: /iPhone|Android/.test(s.ua) ? "phone" : "web" }, lookup: false }
  const ua = /^([A-Za-z-]+)/.exec(s.ua)?.[1]?.toLowerCase()
  return { actor: { kind: "script", name: s.forwarded ? "Another device" : ua || "A script" }, lookup: loopback(s.remote) && !s.forwarded }
}

export function withCaller(a: Actor, c: Caller | null): Actor {
  if (!c) return a
  if (a.kind === "script") return { ...a, name: c.name }
  return a
}
