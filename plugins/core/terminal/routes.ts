import fs from "node:fs"
import path from "node:path"
import { HTTPError, type Request } from "../../../core/plugins.ts"
import { asPaste, type CaptureFormat, type Ended, unmarked, type Backend, type Listed as Shell } from "./backend.ts"
import { defaultShell, progName, shellsHere } from "./shells.ts"
import { TERMINAL_ID, clamp, plugin, scrollback, sessions } from "./shared.ts"
import { LOCAL, backendForNew, backendOf, backends, fallback, findShell, runsHere } from "./backends.ts"
import { endOf, screenOf, setMeta } from "./terms.ts"
import { end, endHere, start } from "./start.ts"
import { starting } from "./machines.ts"
import { listChanged, remoteList } from "./list.ts"

const cleanName = (s: string) => s.replace(/[\s\p{Cc}]+/gu, " ").trim().slice(0, 80)

export const lastInput = new Map<string, number>()
export const pageInput = new Map<string, number>()
type Sent = { at: number; by: string; text?: string; keys?: string[] }
const inputs = new Map<string, Sent[]>()
function typed(id: string, sent?: Omit<Sent, "at">) {
  lastInput.set(id, Date.now())
  if (sent) {
    const log = inputs.get(id) ?? []
    log.push({ at: Date.now(), ...sent, ...(sent.text ? { text: sent.text.length > 500 ? `${sent.text.slice(0, 500)}…` : sent.text } : {}) })
    inputs.set(id, log.slice(-20))
  }
  setTimeout(listChanged, 400)
}
const settle = (text: string) => Math.min(1000, 150 + Math.floor(text.length / 4))
async function sendText(b: Backend, id: string, text: string, enter: boolean, by = "app") {
  lastInput.set(id, Date.now())
  if (text) await b.send(id, { text, paste: asPaste(text) })
  if (enter) {
    if (text) await new Promise((r) => setTimeout(r, settle(text)))
    await b.send(id, { keys: ["Enter"] })
  }
  typed(id, { by, ...(text ? { text } : {}), ...(enter ? { keys: ["Enter"] } : {}) })
}

const WAITS = new Set(["exit", "quiet"])
const MAX_WAIT = 3600

async function endedList() {
  const all = await Promise.all(backends().map(async (b) => (await b.list({ ended: true }).catch((): Shell[] => [])).filter((x) => x.exit).map((x) => ({ b, x }))))
  return all.flat().sort((a, b) => a.x.exit!.at - b.x.exit!.at).map(({ x }) => ({ id: x.id, command: x.command ?? "", ...(x.meta?.name ? { name: x.meta.name } : {}),
    started: x.created, exit: x.exit! }))
}
async function endedOf(id: string): Promise<{ b: Backend; exit: Ended } | null> {
  for (const b of backends()) {
    const x = (await b.list({ ended: true }).catch((): Shell[] => [])).find((y) => y.id === id && y.exit)
    if (x) return { b, exit: x.exit! }
  }
  const e = endOf(id)
  return e ? { b: fallback, exit: e } : null
}

async function waitFor(id: string, wants: string[], o: { ms: number; quiet: number; abort: AbortSignal; match?: RegExp }) {
  const want = new Set(wants.length ? wants : o.match ? [] : ["exit"])
  if (o.match) want.add("match")
  const since = Date.now()
  const result = (met: string | null, exit?: { code: number; signal: number; lost?: boolean } | null, matched?: string) => ({
    met, ...(matched !== undefined ? { matched } : {}), timedOut: met === null && !o.abort.aborted, waited: Math.round((Date.now() - since) / 100) / 10, for: [...want],
    ...(exit ? { exit } : {}) })
  const gone = async () => {
    const told = endOf(id)
    if (!told && (await backendOf(id))) return null
    const e = told ?? (await endedOf(id))?.exit
    return e ? { code: e.code, signal: e.signal, ...(e.lost ? { lost: true } : {}) } : { code: -1, signal: 0 }
  }
  if (!(await backendOf(id)) && !(await endedOf(id))) throw new HTTPError(404, noTerminal(id))
  return await new Promise<ReturnType<typeof result>>((resolve) => {
    let over = false
    const finish = (r: ReturnType<typeof result>) => {
      if (over) return
      over = true
      clearTimeout(timer); clearInterval(poll); exitHeard.delete(onExit); o.abort.removeEventListener("abort", stop)
      resolve(r)
    }
    const check = async () => {
      const exit = await gone()
      if (exit) return finish(result(want.has("exit") ? "exit" : null, exit))
      if (o.match) {
        const b = await backendOf(id), text = b ? await screenOf(b, id, 200) : ""
        const hit = o.match.exec(text)
        if (hit) return finish(result("match", null, hit[0].slice(0, 500)))
      }
      if (want.has("quiet")) {
        const x = (await findShell(id))?.x, last = Math.max(x?.activity ?? 0, lastInput.get(id) ?? 0, since)
        if (Date.now() - last >= o.quiet) finish(result("quiet"))
      }
    }
    const onExit = (x: string) => { if (x === id) void check() }
    const stop = () => finish(result(null))
    const timer = setTimeout(stop, o.ms)
    const poll = setInterval(() => void check(), want.has("quiet") ? Math.min(1000, o.quiet / 2) : 500)
    exitHeard.add(onExit)
    o.abort.addEventListener("abort", stop)
    void check()
  })
}
export const exitHeard = new Set<(id: string) => void>()
plugin.provide("terminal:wait", (id: string, o: { for?: string[]; timeout?: number; quiet?: number; signal?: AbortSignal } = {}) =>
  waitFor(id, (o.for ?? []).filter((w) => WAITS.has(w)), { ms: Math.min(MAX_WAIT, o.timeout ?? 300) * 1000, quiet: (o.quiet ?? 2) * 1000,
    abort: o.signal ?? new AbortController().signal }))

async function owner(req: Request) {
  await plugin.ownerOnly(req, "the terminal")
}
function localId(req: Request) {
  const id = req.arg(0)
  if (!TERMINAL_ID.test(id)) throw new HTTPError(400, "a terminal id is letters, digits, - and _")
  if (id.includes("@")) throw new HTTPError(400, `${id} is not a local terminal id`)
  return id
}
async function mustRun(id: string): Promise<Backend> {
  const b = await backendOf(id)
  if (!b) throw new HTTPError(404, noTerminal(id, "terminal session"))
  return b
}

plugin.route("GET", "terminals/shells", async (req) => {
  await owner(req)
  const all = await shellsHere(), dflt = defaultShell()
  const name = all.find((x) => x.shell === dflt)?.label ?? progName(dflt)
  return { choices: [{ value: "", label: `Default (${name})` }, ...all.map((x) => ({ value: x.shell, label: x.label }))] }
})

plugin.provide("terminal:trouble", () => backends().map((b) => b.trouble?.()).find(Boolean)?.text ?? null)
const noTerminal = (id: string, what = "terminal") => {
  const t = backends().map((b) => b.trouble?.()).find(Boolean)
  return `there's no ${what} '${id}' (vau terminal lists them)${t ? `, unless ${t.text}` : ""}`
}

plugin.route("GET", "terminals/sessions", async (req) => {
  await owner(req)
  const trouble = backends().map((b) => b.trouble?.()).find(Boolean)
  return { sessions: await remoteList(), backend: (await backendForNew()).name, ...(starting.size ? { starting: [...starting.keys()] } : {}), ...(req.query.ended ? { ended: await endedList() } : {}),
    ...(trouble ? { trouble } : {}) }
})

plugin.route("GET", "terminals/*/capture", async (req) => {
  await owner(req)
  const id = localId(req)
  const format: CaptureFormat = req.query.format === "vt" || req.query.format === "html" ? req.query.format : "text"
  const lines = req.query.lines === "all" ? null : req.query.lines ? clamp(req.query.lines, 1, scrollback() + 500, 50) : undefined
  const b = (await backendOf(id)) ?? (await endedOf(id))?.b
  if (!b) throw new HTTPError(404, noTerminal(id))
  const c = await b.capture(id, { format, lines }).catch((e: Error) => { throw new HTTPError(409, e.message) })
  return { id, format, ...c }
})

plugin.route("POST", "terminals/*", async (req) => {
  await owner(req)
  const id = localId(req)
  if (await runsHere(id)) return { id, started: false }
  const cwd = typeof req.body?.cwd === "string" && path.isAbsolute(req.body.cwd) ? req.body.cwd : null
  if (cwd && !fs.statSync(cwd, { throwIfNoEntry: false })?.isDirectory()) throw new HTTPError(404, `there's no folder ${cwd}`)
  const command = typeof req.body?.command === "string" && req.body.command.trim() ? req.body.command.trim() : undefined
  const name = typeof req.body?.name === "string" ? cleanName(req.body.name) : ""
  const cols = clamp(req.body?.cols, 2, 1000, 120), rows = clamp(req.body?.rows, 1, 500, 40)
  if (!starting.has(id)) starting.set(id, start(id, cols, rows, LOCAL, { command, cwd, ...(name ? { name } : {}) }).finally(() => starting.delete(id)))
  try { await starting.get(id)! } catch (e) {
    const ended = command ? await endedOf(id) : null
    if (!ended) throw e
    return { id, started: true, exit: ended.exit }
  }
  return { id, started: true }
}, { lock: false })

plugin.route("POST", "terminals/*/name", async (req) => {
  await owner(req)
  const id = localId(req)
  await mustRun(id)
  const name = typeof req.body?.name === "string" ? cleanName(req.body.name) : ""
  await setMeta(id, { name: name || null })
  return { id, name: name || null }
}, { lock: false })

plugin.route("GET", "terminals/*/inputs", async (req) => {
  await owner(req)
  const id = localId(req)
  return { id, inputs: inputs.get(id) ?? [] }
})

plugin.route("POST", "terminals/*/send", async (req) => {
  await owner(req)
  const id = localId(req)
  const b = await mustRun(id)
  const keys: string[] = Array.isArray(req.body?.keys) ? req.body.keys.map(String).filter(Boolean) : []
  const by = typeof req.http?.headers["x-union-client"] === "string" ? req.http.headers["x-union-client"] : "app"
  if (keys.length) {
    await b.send(id, { keys }).catch((e: Error) => { throw new HTTPError(400, e.message) })
    typed(id, { by, keys })
    return { id, keys }
  }
  const text = typeof req.body?.text === "string" ? unmarked(req.body.text) : ""
  const enter = req.body?.enter !== false
  if (!text && !enter) throw new HTTPError(400, "send needs a text (or enter)")
  await sendText(b, id, text, enter, by)
  return { id, sent: text.length, enter }
}, { lock: false })

plugin.route("POST", "terminals/*/wait", async (req) => {
  await owner(req)
  const id = localId(req)
  const wants: string[] = (Array.isArray(req.body?.for) ? req.body.for : String(req.body?.for ?? "").split(",")).map((x: unknown) => String(x).trim()).filter(Boolean)
  const bad = wants.find((w) => !WAITS.has(w))
  if (bad) throw new HTTPError(400, `\`for\` is exit or quiet: not '${bad}'`)
  const timeout = Math.max(0, Math.min(MAX_WAIT, Number(req.body?.timeout ?? 300) || 0))
  const quiet = Math.max(0.2, Math.min(600, Number(req.body?.quiet ?? 2) || 2))
  let match: RegExp | undefined
  if (typeof req.body?.match === "string" && req.body.match) {
    try { match = new RegExp(req.body.match, "m") } catch (e) { throw new HTTPError(400, `\`match\` isn't a pattern: ${(e as Error).message}`) }
  }
  const abort = new AbortController(), sock = req.http?.socket, gone = () => abort.abort()
  sock?.once("close", gone)
  try { return { id, ...await waitFor(id, wants, { ms: timeout * 1000, quiet: quiet * 1000, abort: abort.signal, match }) } } finally { sock?.off("close", gone) }
}, { lock: false })

plugin.route("DELETE", "terminals/*", async (req) => {
  await owner(req)
  const id = localId(req)
  const b = await mustRun(id)
  const s = sessions.get(id), keep = req.query.keep === "1"
  if (s) end(s, keep)
  else await endHere(b, id, keep)
  listChanged()
  return { id, ended: true }
}, { lock: false })
