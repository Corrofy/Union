import { closeView, confirmDialog, notify, notifyError, onReconnect, op } from "@union"

type Live = { id: string; end: () => void }
const live = new Map<string, Live>()
let last = ""

export function register(t: Live) {
  live.set(t.id, t)
  return () => { if (live.get(t.id) === t) live.delete(t.id) }
}

export const touch = (id: string) => { last = id }
export const current = () => live.get(last) ?? null

const parked = new Map<string, () => void>()
const closedNow = new Set<string>()
export const parkTerminal = (id: string, letGo: () => void) => { parked.set(id, letGo) }
export const unparkTerminal = (id: string) => { parked.delete(id) }
export const closedJustNow = (id: string) => closedNow.has(id)
function letGo(id: string) {
  const f = parked.get(id)
  parked.delete(id)
  f?.()
}

export type Session = { id: string; process: string; busy?: boolean; clients: number; started: number; title?: string
  name?: string
  starting?: boolean
  machine?: string; machineLabel?: string
  backend?: string; external?: boolean }

const SHELLS = new Set(["zsh", "bash", "fish", "sh", "dash", "-zsh", "-bash", "-sh", "login", "pwsh", "powershell", "cmd", "wsl"])
export const labelOf = (s: Session) => s.name || (s.process && !SHELLS.has(s.process) ? s.process : "Terminal")
export const busy = (s: Session) => s.busy ?? (!!s.process && !SHELLS.has(s.process))

export async function nameSession(id: string, name: string) {
  const was = sessionById(id), clean = name.replace(/\s+/g, " ").trim()
  const swap = (s: Session | null) => { if (s && now.list) put({ list: now.list.map((x) => (x.id === id ? s : x)) }) }
  swap(was && { ...was, name: clean || undefined })
  try {
    await op("terminal.rename", { id, name: clean })
  } catch (e) {
    swap(was)
    notifyError(e, "Couldn't rename the terminal")
  }
}

function fetchSessions(ms = 1500): Promise<Session[] | null> {
  return new Promise((resolve) => {
    const sock = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/terminals`)
    const done = (v: Session[] | null) => { clearTimeout(timer); sock.close(); resolve(v) }
    const timer = setTimeout(() => done(null), ms)
    sock.onmessage = (e) => {
      try { const m: { t?: string; list?: Session[] } = JSON.parse(e.data); if (m.t === "sessions" && Array.isArray(m.list)) done(m.list) } catch {}
    }
    sock.onerror = () => done(null)
  })
}

async function running(ids: string[]) {
  const list = await fetchSessions()
  const unknown = list ? ids.filter((id) => id.includes("@") && !list.some((s) => s.id === id)) : [...ids]
  const keep = list
    ? list.filter((s) => ids.includes(s.id) && busy(s)).map((s) => ({ id: s.id, label: labelOf(s) }))
    : ids.filter((id) => id.includes("@")).map((id) => ({ id, label: id.split("@")[0] ?? id }))
  return Object.assign(keep, { unknown })
}

async function confirmEnd(ids: string[]) {
  const seen = ws?.readyState === WebSocket.OPEN ? ids.map(sessionById) : []
  const known = seen.length > 0 && seen.every((s) => s && busy(s))
  const r = known ? null : await running(ids)
  const busyOnes = known ? seen.map((s) => labelOf(s!)) : [...r!.map((x) => x.label), ...r!.unknown.filter((id) => !r!.some((x) => x.id === id)).map((id) => {
    const s = sessionById(id)
    return s ? labelOf(s) : "this terminal"
  })]
  if (!busyOnes.length) return null
  const one = busyOnes.length === 1
  return {
    title: one ? `End ${busyOnes[0]}?` : `End ${busyOnes.length} running terminals?`,
    body: one ? "It's still running in this terminal. Ending the session stops it." : `Still running: ${busyOnes.join(", ")}. Ending them stops them.`,
    confirm: one ? "End it" : "End them",
    danger: true,
  }
}

const socketFor = (id: string, q = "") => `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/terminal/${encodeURIComponent(id)}${q}`
const ending = new Set<string>()
function endSession(id: string) {
  letGo(id)
  ending.add(id)
  setTimeout(() => ending.delete(id), 5000)
  if (now.list?.some((s) => s.id === id)) put({ list: now.list })
  const sock = new WebSocket(socketFor(id, "?end=1"))
  sock.onerror = () => sock.close()
}

export async function endForGood(id: string) {
  const ask = await confirmEnd([id])
  if (ask && !(await confirmDialog(ask))) return
  endSession(id)
  closeView(`terminal/${id}`)
}

let closing = new Set<string>()
let closeTimer = 0
export function tabClosed(id: string) {
  closedNow.add(id)
  setTimeout(() => closedNow.delete(id), 1000)
  letGo(id)
  if (ending.has(id)) return
  closing.add(id)
  clearTimeout(closeTimer)
  closeTimer = window.setTimeout(() => { void settle([...closing]); closing = new Set() }, 0)
}
async function settle(ids: string[]) {
  const keep = await running(ids)
  const theirs = new Set((getSessions().list ?? []).filter((s) => s.external).map((s) => s.id))
  for (const id of ids) if (!keep.some((k) => k.id === id) && !keep.unknown.includes(id) && !theirs.has(id)) endSession(id)
  keep.splice(0, keep.length, ...keep.filter((k) => !theirs.has(k.id)))
  if (!keep.length) return
  const one = keep.length === 1
  notify(one ? `${keep[0].label} is still running, in Terminals` : `${keep.length} terminals are still running, in Terminals`, {
    action: { label: one ? "End it" : "End them", run: () => keep.forEach((k) => endSession(k.id)) },
  })
}

type Sessions = { list: Session[] | null; refused: string; lost: boolean }
let now: Sessions = { list: null, refused: "", lost: false }
const listeners = new Set<() => void>()
let ws: WebSocket | null = null, timer = 0, tries = 0
const LOST_AFTER = 2
const put = (next: Partial<Sessions>) => {
  if (next.list && ending.size) next = { ...next, list: next.list.filter((s) => !ending.has(s.id)) }
  now = { ...now, ...next }
  listeners.forEach((f) => f())
}

function connect() {
  const sock = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/terminals`)
  ws = sock
  sock.onmessage = (e) => {
    if (typeof e.data !== "string") return
    let m: { t?: string; list?: Session[]; reason?: string }
    try { m = JSON.parse(e.data) } catch { return }
    if (m.t === "sessions" && Array.isArray(m.list)) { tries = 0; put({ list: m.list, refused: "", lost: false }) }
    else if (m.t === "refused") put({ refused: m.reason ?? "refused" })
  }
  sock.onclose = () => {
    if (ws !== sock || now.refused) return
    if (tries >= LOST_AFTER && !now.lost) put({ lost: true })
    timer = window.setTimeout(connect, Math.min(10000, 500 * 2 ** Math.min(tries++, 5)))
  }
}

export function retrySessions() {
  if (!now.lost || !listeners.size) return
  clearTimeout(timer)
  tries = 0
  connect()
}

function disconnect() {
  const sock = ws
  ws = null; tries = 0
  clearTimeout(timer)
  sock?.close()
}
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.hidden) disconnect()
  else if (listeners.size && !ws) connect()
})

let followsServer = false
export function subscribeSessions(fn: () => void) {
  listeners.add(fn)
  if (!followsServer) { followsServer = true; onReconnect(retrySessions) }
  if (!ws && !document.hidden) connect()
  return () => {
    listeners.delete(fn)
    // (a view redrawn drops its last listener and takes one again a frame later: the socket outlives that)
    if (!listeners.size) setTimeout(() => { if (!listeners.size) disconnect() }, 1000)
  }
}
export const getSessions = () => now
export const sessionById = (id: string) => now.list?.find((s) => s.id === id) ?? null
