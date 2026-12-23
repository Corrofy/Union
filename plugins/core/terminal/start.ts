import fs from "node:fs"
import path from "node:path"
import { type RawData, WebSocket } from "ws"
import { logger, readableImage, span } from "../../../core/plugins.ts"
import type { BackendEvent, Backend, Cell, Listed as Shell, Made, Spec } from "./backend.ts"
import { wslPath } from "./launch.ts"
import { progName } from "./shells.ts"
import { byUs, closes, SIGHUP, type Ended } from "./state.ts"
import { CLOSE } from "./closes.ts"
import { type Session, TERMINAL_ID, WIN, clamp, plugin, scrollback, sessions, shell } from "./shared.ts"
import { LOCAL, backendForNew, backendOf, context, env, fallback, keeper, ours, upload } from "./backends.ts"
import { apply, metas, terms, vaultDir } from "./terms.ts"
import { listChanged } from "./list.ts"
import { letGoUnwatched } from "./unwatched.ts"
import { exitHeard, lastInput, pageInput } from "./routes.ts"

const log = logger("terminal")

const DROP_BEHIND = 16 << 20
const HOLD_BEHIND = 1 << 20, RESUME_BEHIND = 256 << 10, STALL_MS = 3000

const sent = (s: Session, ws: WebSocket, n: number) => s.owed.set(ws, (s.owed.get(ws) ?? 0) + n)

function pace(s: Session) {
  let least = Infinity
  for (const ws of s.acks) least = Math.min(least, s.owed.get(ws) ?? 0)
  const hold = least !== Infinity && least > HOLD_BEHIND
  clearTimeout(s.stall)
  if (hold || s.held) s.stall = setTimeout(() => { for (const ws of s.acks) if (s.owed.get(ws)! > RESUME_BEHIND) s.acks.delete(ws); pace(s) }, STALL_MS)
  if (hold === s.held || (!hold && least !== Infinity && least > RESUME_BEHIND)) return
  s.held = hold
  if (hold) s.link.pause?.(); else s.link.resume?.()
}

function flush(s: Session) {
  if (!s.queued) return
  const bytes = Buffer.from(s.queued, "utf8")
  s.queued = ""
  for (const ws of s.clients) {
    if (ws.readyState !== ws.OPEN || s.pending.has(ws)) continue
    if (ws.bufferedAmount > DROP_BEHIND) { ws.terminate(); continue }
    ws.send(bytes)
    sent(s, ws, bytes.length)
  }
  pace(s)
}

export async function start(id: string, cols: number, rows: number, from = LOCAL,
  o: { command?: string; cwd?: string | null; name?: string } = {}): Promise<{ s: Session; fresh: boolean }> {
  const timing = span("terminal.start", { how: "running" })
  let b = await backendOf(id)
  timing.mark("find")
  const fresh = !b
  if (!b) {
    b = await backendForNew()
    const sh = shell(), command = o.command ? { command: o.command, cwd: o.cwd ?? null } : null
    const spec: Spec = { shell: sh, run: command, only: !!command, cwd: o.cwd || vaultDir(), env: env(), ctx: context(id, from, sh), cols, rows, scrollback: scrollback() }
    const made: Made = { command: o.command ?? progName(sh), ...(o.name ? { meta: { name: o.name } } : {}) }
    timing.tags.how = "new"
    try { await b.create(id, spec, made) } catch (e) {
      if (b !== keeper || /no pseudo-terminal left/.test((e as Error).message)) throw e
      log.error("the keeper couldn't start a shell, so this server holds it and restarting the server ends it", e)
      b = fallback
      await b.create(id, spec, made)
    }
    if (!b.setMeta && made.meta) metas.set(id, made.meta)
    timing.mark("shell")
  }
  const backend = b
  const link = await backend.attach(id, cols, rows)
  timing.mark("attach")
  const s: Session = { id, backend, link, clients: new Set(), started: Date.now(), pending: new Set(),
    opened: `${timing.tags.how} ${Math.round(timing.end())}ms`, queued: "", owed: new Map(), acks: new Set(), held: false }
  link.onData((data) => {
    if (!s.queued) queueMicrotask(() => flush(s))
    s.queued += data
  })
  link.onExit(async (exit) => {
    clearTimeout(s.stall)
    flush(s)
    if (sessions.get(id) === s) sessions.delete(id)
    listChanged()
    let gone = exit
    const t = terms.get(id), by = t ? byUs(t) : null
    if (!exit && !by) {
      const x = (await backend.list({ ended: true }).catch((): Shell[] => [])).find((y) => y.id === id)
      if (x && !x.exit) {
        for (const ws of s.clients) ws.close(1012, "reattach")
        return
      }
      if (x?.exit) gone = { code: x.exit.code, signal: x.exit.signal, lost: !!x.exit.lost }
      else if (ours(backend)) gone = { code: 0, signal: 0, lost: true }
    }
    const { code, signal, lost } = by ? { code: 0, signal: SIGHUP, lost: false } : gone ?? { code: 0, signal: 0, lost: false }
    if (!backend.events || (!exit && !by)) exited(id, { code, signal, lost })
    for (const ws of s.clients) {
      if (ws.readyState !== ws.OPEN) continue
      ws.send(JSON.stringify({ t: "exit", code, signal, ...(lost ? { lost: true } : {}), ...(by && !by.keep ? { ended: true } : {}) }))
      ws.close(CLOSE.exited, "exited")
    }
  })
  sessions.set(id, s)
  letGoUnwatched(s)
  reopened(id)
  apply(id, { type: fresh ? "start" : "late" })
  listChanged()
  return { s, fresh }
}

const closedFile = () => path.join(plugin.localDir(), "ended.json")
let earlier: Set<string> | null = null
export function closedEarlier() {
  if (!earlier) {
    try {
      const v: unknown = JSON.parse(fs.readFileSync(closedFile(), "utf8"))
      earlier = new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])
    } catch { earlier = new Set() }
  }
  return earlier
}
export const closesTabs = (id: string) => { const t = terms.get(id); return t ? closes(t) : closedEarlier().has(id) }
let closedWrite: ReturnType<typeof setTimeout> | null = null
export function keepClosed() {
  closedWrite ??= setTimeout(() => {
    closedWrite = null
    const ids = [...closedEarlier()].filter((id) => !terms.has(id)).concat([...terms].filter(([, t]) => closes(t)).map(([id]) => id)).slice(-500)
    try { fs.mkdirSync(plugin.localDir(), { recursive: true }); fs.writeFileSync(closedFile(), JSON.stringify(ids)) } catch {}
  }, 1000)
}
export function reopened(id: string) {
  const t = terms.get(id)
  if (t?.phase.state === "ended") terms.delete(id)
  if (closedEarlier().delete(id) || (t && closes(t))) keepClosed()
}

function exited(id: string, exit: { code: number; signal: number; lost?: boolean }) {
  if (terms.get(id)?.phase.state === "ended") return
  const p = apply(id, { type: "exit", code: exit.code, signal: exit.signal, lost: !!exit.lost })?.phase
  if (p?.state !== "ended") return
  metas.delete(id)
  tellEnded(id, p)
  for (const fn of exitHeard) fn(id)
  listChanged()
}

function tellEnded(id: string, p: Ended) {
  plugin.emit("terminal.ended", { id, code: p.code, signal: p.signal, ...(p.lost ? { lost: true } : {}), ...(p.by && !p.by.keep ? { onPurpose: true } : {}) })
}

export function end(s: Session, keep = false) {
  apply(s.id, { type: "end", keep })
  void s.backend.kill(s.id).catch(() => {})
}
export async function endHere(b: Backend, id: string, keep = false) {
  apply(id, { type: "end", keep })
  await b.kill(id)
  if (!b.events) exited(id, { code: 0, signal: SIGHUP })
}

export function onEvent(b: Backend, ev: BackendEvent) {
  if (ev.type === "trouble") { log.error(`${b.label}'s terminal server${ev.id ? `, ${ev.id}` : ""}: ${ev.text}`); return }
  if (!TERMINAL_ID.test(ev.id)) return
  if (ev.type === "exited") return exited(ev.id, ev.exit)
  if (ev.type === "started") {
    reopened(ev.id)
    plugin.emit("terminal.started", { id: ev.id, ...(ev.info?.command ? { command: ev.info.command } : {}), ...(ev.info?.meta?.name ? { name: ev.info.meta.name } : {}) })
  }
  if (ev.type === "meta" && b.setMeta) metas.set(ev.id, ev.meta)
  listChanged()
}

export function resize(s: Session, cols: number, rows: number, cell?: Cell) {
  const same = s.link.cols === cols && s.link.rows === rows
  if (same && (!cell || (cell.width === s.cell?.width && cell.height === s.cell?.height))) return
  if (cell) s.cell = cell
  s.link.resize(cols, rows, cell)
  if (same) return
  const msg = JSON.stringify({ t: "size", cols, rows })
  for (const ws of s.clients) if (ws.readyState === ws.OPEN) ws.send(msg)
}

export function attach(s: Session, ws: WebSocket, fresh: boolean) {
  flush(s); clearTimeout(s.unwatched)
  s.clients.add(ws)
  listChanged()
  ws.send(JSON.stringify({ t: "attached", fresh, scrollback: scrollback(), ...(fresh ? { started: s.opened } : {}) }))
  ws.send(JSON.stringify({ t: "size", cols: s.link.cols, rows: s.link.rows }))
  s.pending.add(ws)
  s.link.snapshot((picture) => {
    flush(s)
    s.pending.delete(ws)
    if (!picture || ws.readyState !== ws.OPEN) return
    const bytes = Buffer.from(picture, "utf8")
    ws.send(bytes)
    sent(s, ws, bytes.length)
  })
  const uploads = new Map<string, string>()
  let pasted = Promise.resolve()
  ws.on("message", (data: RawData, binary: boolean) => {
    const buf = Array.isArray(data) ? Buffer.concat(data) : Buffer.isBuffer(data) ? data : Buffer.from(data)
    if (binary) {
      s.link.write(buf)
      if (!buf.includes(27) || buf.length === 1) { lastInput.set(s.id, Date.now()); pageInput.set(s.id, Date.now()) }
      if (buf.includes(13)) setTimeout(listChanged, 400)
      return
    }
    let msg: { t?: string; cols?: number; rows?: number; cw?: number; ch?: number; id?: string; name?: string; data?: string; last?: boolean; lines?: number; n?: number }
    try { msg = JSON.parse(buf.toString("utf8")) } catch { return }
    if (msg.t === "resize") resize(s, clamp(msg.cols, 2, 1000, s.link.cols), clamp(msg.rows, 1, 500, s.link.rows),
      msg.cw && msg.ch ? { width: clamp(msg.cw, 1, 200, 8), height: clamp(msg.ch, 1, 200, 16) } : undefined)
    else if (msg.t === "ack" && Number.isSafeInteger(msg.n)) {
      s.owed.set(ws, Math.max(0, (s.owed.get(ws) ?? 0) - msg.n!))
      s.acks.add(ws)
      pace(s)
    }
    else if (msg.t === "close") end(s)
    else if (msg.t === "upload") {
      let file: string | null = null
      try { file = upload(s.id, uploads, msg) } catch (e) { log.error("upload", e); return }
      if (file) pasted = pasted.then(() => readableImage(file!)).then(async (f) => {
        const wsl = await inWsl(s)
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ t: "uploaded", path: wsl ? wslPath(f) : f }))
      }).catch((e) => log.error("upload", e))
    }
  })
  ws.on("close", () => {
    for (const f of uploads.values()) fs.rmSync(f, { force: true })
    s.clients.delete(ws)
    s.pending.delete(ws)
    s.owed.delete(ws)
    if (s.acks.delete(ws)) pace(s)
    letGoUnwatched(s)
    listChanged()
  })
}

async function inWsl(s: Session) {
  return WIN && (await s.backend.list().catch((): Shell[] => [])).find((x) => x.id === s.id)?.process === "wsl"
}
