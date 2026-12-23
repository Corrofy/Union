import os from "node:os"
import path from "node:path"
import { type RawData, WebSocket } from "ws"
import { machineSocket, processTable, span } from "../../../core/plugins.ts"
import type { Listed as Shell } from "./backend.ts"
import { progName } from "./shells.ts"
import { plugin, sessions } from "./shared.ts"
import { backends } from "./backends.ts"
import { nameOf, terms } from "./terms.ts"
import { allowed, terminalMachines } from "./machines.ts"
import { lastInput, pageInput } from "./routes.ts"

const SHELLS = new Set(["zsh", "bash", "fish", "sh", "dash", "-zsh", "-bash", "-sh", "login", "pwsh", "powershell", "cmd", "wsl", ""])
const VERSION = /^\d+(\.\d+)+$/

/** A shell's process by its name: on Linux node-pty reports the path it started by ("/bin/bash"). */
export const byName = (x: Shell): Shell => (x.process?.includes("/") ? { ...x, process: path.basename(x.process) } : x)

/** What runs in front in a shell, or null at its prompt. A script reads as its interpreter, so a shell's name is
 *  checked against the foreground group: not the shell itself, something runs. */
export async function inFront(x: Shell): Promise<string | null> {
  if (process.platform === "win32") return frontOnWindows(x)
  if (!SHELLS.has(x.process) && !VERSION.test(x.process)) return x.process
  if (!x.pid) return SHELLS.has(x.process) ? null : x.process
  const all = await processTable()
  const fg = all.get(x.pid)?.tpgid ?? 0
  if (fg <= 0 || fg === x.pid) return SHELLS.has(x.process) ? null : x.process
  const [bin = "", ...rest] = (all.get(fg)?.args ?? "").split(/\s+/)
  const name = path.basename(bin).replace(/^-/, "")
  const script = SHELLS.has(name) ? rest.find((a) => !a.startsWith("-")) : undefined
  return (script && !rest.includes("-c") ? path.basename(script) : name) || x.process || "shell"
}

async function frontOnWindows(x: Shell): Promise<string | null> {
  if (!x.pid) return null
  const all = [...await processTable()]
  const kid = all.filter(([, p]) => p.ppid === x.pid).sort((a, b) => b[1].started - a[1].started)[0]
  return kid ? progName(argv0(kid[1].args)) || "program" : null
}
const argv0 = (line: string) => (line.startsWith('"') ? line.slice(1, line.indexOf('"', 1) >>> 0) : line.split(" ")[0])

export type Listed = { id: string; process: string; busy: boolean; clients: number; started: number; title?: string
  name?: string; starting?: boolean; external?: boolean; machine?: string; machineLabel?: string
  backend?: string; pid?: number; via?: number; cwd?: string; command?: string; cols?: number; rows?: number
  activity?: number; typed?: number; quiet?: number; ended?: boolean }

const HOST = os.hostname().replace(/\.local$/, "")
/** A pane's title as a name: a shell's default isn't one. */
function titleOf(raw: string) {
  const t = raw.replace(/^[^\p{L}\p{N}]+/u, "").trim()
  return !t || t === HOST || t === os.hostname() ? undefined : t.slice(0, 120)
}

const ECHO = 3000
const outputs = new Map<string, { activity: number; out: number }>()
function outputOf(id: string, activity: number) {
  const was = outputs.get(id), typed = lastInput.get(id) ?? 0
  const out = !was ? activity : activity !== was.activity && Math.abs(activity - typed) > ECHO ? activity : was.out
  outputs.set(id, { activity, out })
  return out
}

let lastLocal: { at: number; list: Promise<Listed[]> } | null = null
const LIST_FRESH = 1900
export function localList(): Promise<Listed[]> {
  if (lastLocal && performance.now() - lastLocal.at < LIST_FRESH) return lastLocal.list
  const mine = { at: performance.now(), list: readList() }
  lastLocal = mine
  mine.list.catch(() => { if (lastLocal === mine) lastLocal = null })
  return mine.list
}
export { lastLocal }

async function readList(): Promise<Listed[]> {
  const out = new Map<string, Listed>(), timing = span("terminal.list")
  const all = backends(), lists = await Promise.all(all.map((b) => b.list().catch((): Shell[] => [])))
  timing.mark("backends")
  for (const [i, b] of all.entries()) {
    for (const x of lists[i].map(byName)) {
      if (out.has(x.id)) continue
      if (x.activity) outputOf(x.id, x.activity)
      const s = sessions.get(x.id)
      const clients = s ? s.clients.size + Math.max(0, x.attached - 1) : x.attached
      const front = await inFront(x)
      const t = terms.get(x.id)
      out.set(x.id, { id: x.id, process: front ?? x.process, busy: front !== null, clients, started: x.created || s?.started || 0,
        title: front !== null ? titleOf(x.title ?? "") : undefined, backend: b.name,
        ...(x.cwd ? { cwd: x.cwd } : {}), ...(x.command ? { command: x.command } : {}),
        ...(x.cols ? { cols: x.cols, rows: x.rows } : {}), ...(x.activity ? { activity: x.activity } : {}),
        ...(t?.starting ? { starting: true as const } : {}),
        ...(x.meta?.name ? { name: x.meta.name } : nameOf(x.id) ? { name: nameOf(x.id) } : {}),
        ...(x.exit ? { ended: true } : {}), ...(x.external ? { external: true } : {}),
        ...(x.pid ? { pid: x.pid } : {}), ...(x.via ? { via: x.via } : {}) })
    }
  }
  timing.mark("in front")
  for (const id of outputs.keys()) if (!out.has(id)) outputs.delete(id)
  timing.tags.sessions = String(out.size)
  timing.end()
  return [...out.values()].sort((a, b) => a.started - b.started)
}

type Remote = { sock: WebSocket; list: Listed[] }
export const remotes = new Map<string, Remote>()

async function list(local: boolean): Promise<Listed[]> {
  const mine = await localList()
  return local ? mine : [...mine, ...[...remotes.values()].flatMap((r) => r.list)]
}
export const remoteList = () => list(false)

async function followMachines() {
  const want = await terminalMachines()
  for (const [id, r] of remotes) if (!want.some((m) => m.id === id)) { r.sock.terminate(); remotes.delete(id); listChanged() }
  for (const m of want) {
    if (remotes.has(m.id) || ![...watchers.values()].some((local) => !local)) continue
    const sock = machineSocket(m, "terminals", { local: "1" })
    const r: Remote = { sock, list: [] }
    remotes.set(m.id, r)
    sock.on("message", (data: RawData) => {
      let msg: { t?: string; list?: Listed[] }
      try { msg = JSON.parse(String(data)) } catch { return }
      if (msg.t !== "sessions" || !Array.isArray(msg.list)) return
      r.list = msg.list.filter((x) => x && typeof x.id === "string" && !x.id.includes("@"))
        .map((x) => ({ ...x, id: `${x.id}@${m.id}`, machine: m.id, machineLabel: m.label }))
      listChanged()
    })
    const gone = () => { if (remotes.get(m.id) === r) { remotes.delete(m.id); listChanged() } }
    sock.on("close", gone)
    sock.on("error", gone)
  }
}

function stopFollowing() {
  for (const r of remotes.values()) r.sock.terminate()
  remotes.clear()
}

const watchers = new Map<WebSocket, boolean>()
const sent = new WeakMap<WebSocket, string>()
let listTimer: ReturnType<typeof setTimeout> | null = null
let poll: ReturnType<typeof setInterval> | null = null
let follow: ReturnType<typeof setInterval> | null = null

let sending = Promise.resolve()
export function sendList() {
  sending = sending.then(sendOnce, sendOnce)
  return sending
}
async function sendOnce() {
  for (const local of [true, false]) {
    const to = [...watchers].filter(([, l]) => l === local).map(([ws]) => ws)
    if (!to.length) continue
    const text = await sessionsText(local)
    for (const ws of to) send(ws, text)
  }
}
const sessionsText = async (local: boolean) => JSON.stringify({ t: "sessions", list: (await list(local)).map(({ activity: _, ...x }) => x) })
const send = (ws: WebSocket, text: string) => { if (ws.readyState === ws.OPEN && sent.get(ws) !== text) { sent.set(ws, text); ws.send(text) } }

export function listChanged() {
  lastLocal = null
  if (!watchers.size || listTimer) return
  listTimer = setTimeout(() => { listTimer = null; void sendList() }, 50)
}
export function listNow() { lastLocal = null; return sendList() }

plugin.socket("terminals", async (ws, req, { query }) => {
  if (!(await allowed(ws, req))) return
  const local = !!query.local
  watchers.set(ws, local)
  send(ws, await sessionsText(local))
  poll ??= setInterval(() => void sendList(), 2000)
  if (!local) {
    follow ??= setInterval(() => void followMachines(), 30000)
    void followMachines()
  }
  ws.on("close", () => {
    watchers.delete(ws)
    if (![...watchers.values()].some((l) => !l)) stopFollowing()
    if (!watchers.size && poll) { clearInterval(poll); poll = null }
  })
})
plugin.onUnload(() => { if (poll) clearInterval(poll); if (listTimer) clearTimeout(listTimer); stopFollowing() })

const shellPids = () => plugin.memo(1, async function shellPids() {
  const map = new Map<number, { id: string; title?: string }>()
  for (const b of backends()) for (const x of await b.list().catch((): Shell[] => [])) if (x.pid) map.set(x.pid, { id: x.id, title: nameOf(x.id) ?? titleOf(x.title ?? "") })
  return map
})

/** The terminal a process runs in, or null: walking the process's parents up to a terminal's shell. */
plugin.provide("terminal:of", async (pid: number): Promise<string | null> => {
  const shells = await shellPids()
  const up = await processTable()
  for (let p = pid, n = 0; p > 1 && n < 30; p = up.get(p)?.ppid ?? 0, n++) {
    const id = shells.get(p)?.id
    if (id) return id
  }
  return null
})

/** A terminal's id and title, whether a program runs in it, when it was last typed into and for how long its
 *  program drew nothing (`quiet`, ms), or null when it isn't running. */
plugin.provide("terminal:info", async (id: string) => {
  const s = (await localList()).find((x) => x.id === id), typed = pageInput.get(id), out = outputs.get(id)?.out
  return s ? { id: s.id, title: s.name ?? s.title, busy: s.busy, ...(typed ? { typed } : {}),
    quiet: out ? Math.max(0, Date.now() - out) : undefined } : null
})
