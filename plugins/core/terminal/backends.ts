import fs from "node:fs"
import path from "node:path"
import os from "node:os"
import { type Access, accessOf, LOCAL as LOCAL_DIR, vauDir, serverUrl } from "../../../core/plugins.ts"
import { localBackend, serverFiles, termdBackend, type Backend, type Listed as Shell } from "./backend.ts"
import { SHELL_DIR } from "./launch.ts"
import { kindOf } from "./shells.ts"
import { PROTOCOL } from "./termd/protocol.ts"
import { NAME, UPLOADS, UPLOADS_KEPT, WIN, plugin, sessions, shell } from "./shared.ts"
import { onEvent } from "./start.ts"

const OLD_SERVERS = Array.from({ length: PROTOCOL - 1 }, (_, i) => serverFiles(NAME, i + 1))
export const keeper = termdBackend(NAME, { daemon: path.join(plugin.dir, "termd", "termd.ts"), log: console.error, oldServers: OLD_SERVERS })
export const fallback = localBackend({
  log: (...a) => console.log("terminal (in this server):", ...a),
  oldServers: OLD_SERVERS,
  adoptOld: async () => !(await keeper.ready().catch(() => false)),
})

export function pluginBackend(): Backend {
  return keeper
}

const given = new Map<string, { b: Backend; off: () => void }>()
export function useBackend(id: string, b: Backend) {
  const was = given.get(id)
  if (was?.b === b) return
  was?.off()
  given.set(id, { b, off: () => {} })
}
export function takeShell(b: Backend, id: string) {
  const was = given.get(id)
  if (was?.b === b) return
  was?.off()
  given.set(id, { b, off: () => {} })
}

export async function listShells() {
  const b = pluginBackend(), list = await b.list().catch((): Shell[] => [])
  for (const x of list) useBackend(x.id, b)
  return list
}

export async function findShell(id: string): Promise<{ b: Backend; x: Shell } | null> {
  for (const b of backends()) {
    const x = (await b.list().catch((): Shell[] => [])).find((s) => s.id === id)
    if (x) { useBackend(id, b); return { b, x } }
  }
  return null
}

export async function backendOf(id: string): Promise<Backend | null> {
  return sessions.get(id)?.backend ?? given.get(id)?.b ?? (await findShell(id))?.b ?? null
}

export async function runsHere(id: string) {
  return !!(await backendOf(id))
}

export function ours(b: Backend) { return b === pluginBackend() || b === fallback }

export const backends = () => [pluginBackend(), ...(keeper === fallback ? [] : [fallback])]
export const backendForNew = async () => pluginBackend()

export const LOCAL = { remote: false, client: "" }
export type From = typeof LOCAL
export const fromReq = (_req: unknown): From => LOCAL

export function env() {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) if (typeof v === "string") out[k] = v
  delete out.ELECTRON_RUN_AS_NODE
  return out
}

export function context(id: string | null, from: From, sh = shell()) {
  const kind = kindOf(sh)
  const localBin = vauDir(LOCAL_DIR)
  const bin = kind === "wsl" ? "/tmp/union-bin" : localBin
  const sep = kind === "wsl" ? ":" : path.delimiter
  const home = process.env[WIN ? "USERPROFILE" : "HOME"] ?? os.homedir()
  const ctx: Record<string, string> = {
    UNION: "1",
    UNION_URL: serverUrl(),
    UNION_VAULT: plugin.vault.path,
    UNION_VAULT_NAME: plugin.vault.config.name,
    UNION_HOME: home,
    TERM: "xterm-256color",
    PATH: [bin, env()[WIN ? "Path" : "PATH"] ?? ""].filter(Boolean).join(sep),
  }
  if (kind !== "wsl") ctx.SHELL_DIR = SHELL_DIR
  if (id) ctx.UNION_TERMINAL = id
  if (from.client) ctx.UNION_CLIENT = from.client
  return ctx
}

async function access(dir: string): Promise<Access> {
  return (await keeper.access(dir)) ?? fs.promises.readdir(dir).then((): Access => ({ ok: true }), (e: NodeJS.ErrnoException) => accessOf(e.code ?? "EIO"))
}
plugin.provide("terminal:access", access)

export async function dropped() {}

function rmOldUploads() {
  let entries: fs.Dirent[]
  try { entries = fs.readdirSync(UPLOADS, { withFileTypes: true }) } catch { return }
  const now = Date.now()
  for (const e of entries) {
    if (e.isDirectory()) continue
    const p = path.join(UPLOADS, e.name)
    try {
      const st = fs.statSync(p)
      if (now - st.mtimeMs > UPLOADS_KEPT) fs.rmSync(p, { force: true })
    } catch { /* gone */ }
  }
}

export function upload(id: string, map: Map<string, string>, msg: { id?: string; name?: string; data?: string; last?: boolean }) {
  const uid = String(msg.id ?? "")
  if (!/^[\w-]{1,64}$/.test(uid)) throw new Error("bad upload id")
  const name = path.basename(String(msg.name ?? "file")).replace(/[^\w.-]+/g, "_").slice(0, 120) || "file"
  const dir = path.join(UPLOADS, id.replace(/[^\w-]/g, "_"))
  fs.mkdirSync(dir, { recursive: true })
  const file = map.get(uid) ?? path.join(dir, `${uid}-${name}`)
  map.set(uid, file)
  const chunk = Buffer.from(String(msg.data ?? ""), "base64")
  fs.appendFileSync(file, chunk)
  if (msg.last) {
    map.delete(uid)
    rmOldUploads()
    return file
  }
  return null
}

export function shellEnv() { return env() }

export async function attachBackend(b: Backend, id: string, cols: number, rows: number) {
  return b.attach(id, cols, rows)
}

for (const b of [keeper, fallback]) b.events?.((ev) => onEvent(b, ev))
