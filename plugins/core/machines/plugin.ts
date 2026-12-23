import crypto from "node:crypto"
import { z } from "zod"
import os from "node:os"
import { API_VERSION, APP_VERSION, bullets, HTTPError, inDesktop, LOADED, localDate, logger, noDesktop, MACHINE_CLIENT, onTailnet, Plugin, reply, replyWithin, running, section, Text } from "../../../core/plugins.ts"
import { shareKept } from "./kept.ts"
import { alerts, duration, EVERY, KEEP_DAYS, machineNow, type Now, report, reportText, sample, SampleRow, watch, type Report, type Sample } from "./health.ts"
import type { Item } from "../../../core/vault.ts"

const Entries = z.array(z.record(z.string(), z.unknown())).catch([])
const Words = z.array(z.unknown()).catch([])

export const plugin = new Plugin(import.meta.url)
const log = logger("machines")

export type Machine = {
  id: string; label: string; url: string; online: boolean; self: boolean
  host?: string; platform?: string; version?: string; commit?: string; plugins?: string[]; vault?: string; error?: string
  desktop?: boolean
  standalone?: boolean
  slow?: boolean
} & Partial<Now>

type Entry = { id: string; label: string; url: string }

const INSTANCE = crypto.randomUUID()
const STANDALONE = process.env.UNION_DESKTOP !== "1"
const HOST = os.hostname().replace(/\.local$/, "")
const ID = /^[a-z0-9][a-z0-9-]{0,62}$/

export const slug = (s: string) => s.toLowerCase().replace(/\.local$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63)

function listed(): Entry[] {
  const raw = plugin.settings({}).machines
  const out: Entry[] = []
  for (const m of Entries.parse(raw)) {
    const id = String(m?.id ?? "").toLowerCase(), url = String(m?.url ?? "").replace(/\/+$/, "")
    if (!ID.test(id) || !onTailnet(url) || out.some((o) => o.id === id)) continue
    out.push({ id, label: String(m.label || id), url })
  }
  return out
}

function enabledPlugins() {
  const skip = plugin.vault.switchedOff()
  return LOADED.map((p) => p.id).filter((id) => !skip.has(id))
}

function vaultId(): string {
  let cur: Item | null
  try { cur = plugin.readSettings("vault") } catch { return "" }
  if (typeof cur?.id === "string" && cur.id) return cur.id
  if (!listed().length) return ""
  const id = crypto.randomUUID()
  plugin.saveSettings({ id }, "vault")
  return id
}

async function self() {
  return { instance: INSTANCE, host: HOST, platform: process.platform, version: APP_VERSION, api: API_VERSION,
    commit: (await running()).commit?.slice(0, 7) ?? "", plugins: enabledPlugins(), vault: vaultId(), desktop: inDesktop(), standalone: STANDALONE, ...machineNow(latest) }
}

const PORT = Number(process.env.PORT || 8793)
const LOOPBACK = new RegExp(`^https?://(127\\.0\\.0\\.1|localhost|\\[::1\\]):${PORT}$`)
const ownUrl = async () => String(await plugin.ask("machines:url", "")).replace(/\/+$/, "")
const knownOwn = new Set<string>()
const isOwn = (url: string, own: string) => LOOPBACK.test(url) || (!!own && url === own) || knownOwn.has(url)

const said = <T extends z.ZodType>(t: T) => t.optional().catch(undefined)
const SIZE = z.number().nonnegative()
const DesktopAnswer = z.object({ error: z.unknown(), value: z.unknown() }).partial().catch({})

const SELF = z.object({
  instance: z.unknown().optional(), host: said(z.string()), platform: said(z.string()), version: said(z.string()), commit: said(z.string()),
  plugins: z.array(z.string()).catch([]), vault: said(z.string()), desktop: z.boolean().catch(false), standalone: z.boolean().catch(false),
  cores: said(z.number().positive()), load: said(SIZE), memory: said(z.object({ total: SIZE, free: SIZE })), display: said(z.boolean()),
})
const answered = new Map<string, { at: number; machine: Machine }>()
const SLOW_GRACE_MS = 2 * 60_000

async function probe(m: Entry, own: string): Promise<Machine> {
  if (isOwn(m.url, own)) {
    const s = await self()
    return { ...m, online: true, self: true, host: s.host, platform: s.platform, version: s.version, commit: s.commit || undefined, plugins: s.plugins,
      vault: s.vault || undefined, desktop: s.desktop, standalone: s.standalone, cores: s.cores, load: s.load, memory: s.memory, display: s.display }
  }
  try {
    const r = await fetch(`${m.url}/api/machines/self`, { headers: MACHINE_CLIENT, signal: AbortSignal.timeout(3000) })
    if (!r.ok) return { ...m, online: false, self: false, error: `answered ${r.status}` }
    const { instance, ...s } = SELF.parse(await r.json())
    if (instance === INSTANCE) knownOwn.add(m.url)
    const machine: Machine = { ...m, online: true, self: instance === INSTANCE, ...s, commit: s.commit || undefined, vault: s.vault || undefined }
    answered.set(m.url, { at: Date.now(), machine })
    return machine
  } catch (e) {
    const last = answered.get(m.url)
    if (e instanceof Error && e.name === "TimeoutError" && last && Date.now() - last.at < SLOW_GRACE_MS) return { ...last.machine, ...m, slow: true }
    answered.delete(m.url)
    return { ...m, online: false, self: false, error: unreachable(e) }
  }
}

function unreachable(e: unknown) {
  if (e instanceof Error && e.name === "TimeoutError") return "no answer"
  const cause = e instanceof Error ? e.cause : undefined
  const code = cause && typeof cause === "object" && "code" in cause ? cause.code : undefined
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "its name isn't found (DNS)"
  if (code === "ECONNREFUSED") return "refused (its server isn't running)"
  return "unreachable"
}

const asked = new Map<string, Promise<Machine>>()
async function machines(): Promise<Machine[]> {
  return plugin.memoStale(20, async function machines(key: string) {
    void key
    vaultId()
    const own = await ownUrl()
    return Promise.all(listed().map((m) => {
      let p = asked.get(m.id)
      if (!p) asked.set(m.id, p = probe(m, own))
      void p.then(() => asked.delete(m.id), () => asked.delete(m.id))
      return p
    }))
  }, JSON.stringify(listed()))
}

async function selfId(): Promise<string | null> {
  const list = listed()
  if (!list.length) return null
  const own = await ownUrl()
  const hit = list.find((m) => isOwn(m.url, own))
  if (hit) return hit.id
  return (await machines()).find((m) => m.self)?.id ?? null
}

async function machine(id: string) {
  const list = await machines(), key = id.trim().toLowerCase()
  return list.find((m) => m.id === id) ?? list.find((m) => m.id.toLowerCase() === key)
    ?? list.find((m) => m.label?.toLowerCase() === key) ?? null
}

shareKept(plugin, machines, vaultId)

plugin.provide("machines", machines)
plugin.provide("machines:machine", machine)
plugin.provide("machines:self", selfId)
plugin.provide("machines:vault", vaultId)
plugin.provide("machines:ids", () => listed().map((m) => m.id))
/** The machine that runs the jobs and writes what plugins generate: device sync's hub if one is set, else the first listed. */
plugin.provide("machines:writer", async () => {
  const hub = String(await plugin.ask<string | null>("sync:hub", null) ?? ""), ids = listed().map((m) => m.id)
  return ids.includes(hub) ? hub : ids[0] ?? null
})

plugin.route("GET", "machines", () => machines())
plugin.route("GET", "machines/self", () => self())
plugin.route("GET", "machines/health", async (req) => {
  await plugin.ownerOnly(req, "This machine's processes")
  return health(req.query.since || "24h")
}, { lock: false })

async function browserThere(all: Machine[]) {
  const own = vaultId()
  return all.find((x) => !x.self && x.online && x.desktop && x.standalone && (!own || x.vault === own)) ?? null
}
async function desktopThere(name: string, args: unknown[], waits = 0) {
  const own = vaultId(), all = await machines()
  const m = await browserThere(all)
  if (!m) {
    const others = all.filter((x) => !x.self)
    const why = others.map((x) => `${x.label} ${!x.online ? `(${x.error ?? "offline"})` : own && x.vault !== own ? "(another vault)"
      : !x.standalone ? "(a laptop's app: only its own tools)" : "(no desktop app attached)"}`)
    throw new Error(`${noDesktop()}${why.length ? ` (${why.join(", ")})` : ""}`)
  }
  let r: Response
  try {
    r = await fetch(`${m.url}/api/machines/desktop`, { method: "POST", headers: { ...MACHINE_CLIENT, "Content-Type": "application/json" },
      body: JSON.stringify({ name, args, waits }), signal: AbortSignal.timeout(replyWithin(waits) + 10_000) })
  } catch { throw new Error(`${m.label}'s desktop app doesn't answer`) }
  const answer = DesktopAnswer.parse(await r.json().catch(() => ({})))
  if (!r.ok) throw new Error(`${String(answer.error || `${m.label} answered ${r.status}`)} (on ${m.label})`)
  return answer.value
}
/** What plugin.desktop does on a server with no desktop app attached. */
plugin.provide("machines:desktop", desktopThere)
/** The machine whose browser this server uses (its tabs' numbers are that browser's): this one, or null. */
plugin.provide("machines:browser", async () => (inDesktop() ? selfId() : (await browserThere(await machines()))?.id ?? null))

plugin.route("POST", "machines/desktop", async (req) => {
  await plugin.ownerOnly(req, "The desktop app's browser")
  if (!inDesktop()) throw new HTTPError(409, noDesktop())
  const name = String(req.body?.name ?? "")
  if (!/^agent:[a-z-]+$/.test(name)) throw new HTTPError(400, "only browser calls")
  const waits = Math.min(3600_000, Math.max(0, Number(req.body?.waits) || 0))
  try { return { value: (await plugin.desktopWaiting(waits, name, ...(Array.isArray(req.body.args) ? req.body.args : []))) ?? null } }
  catch (e) { throw new HTTPError(409, e instanceof Error ? e.message : String(e)) }
}, { lock: false })

plugin.route("GET", "machines/*/**", async (req) => {
  const id = req.arg(0), rest = req.arg(1)
  const m = listed().find((x) => x.id === id)
  if (!m) throw new HTTPError(404, `no machine '${id}' (the machines are in .union/plugins/machines/data.json)`)
  await plugin.ownerOnly(req, "Another machine's API")
  const qs = new URLSearchParams(req.query).toString()
  let r: Response
  try {
    r = await fetch(`${m.url}/api/${rest.split("/").map(encodeURIComponent).join("/")}${qs ? `?${qs}` : ""}`,
      { headers: MACHINE_CLIENT, signal: AbortSignal.timeout(15000) })
  } catch {
    throw new HTTPError(502, `${m.label} doesn't answer`)
  }
  const type = r.headers.get("content-type") ?? "application/octet-stream"
  const body = Buffer.from(await r.arrayBuffer())
  if (r.status === 200) return new Text(body, type, { "Content-Security-Policy": "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'", "X-Content-Type-Options": "nosniff" })
  let err: unknown = { error: body.toString("utf8").slice(0, 500) }
  if (type.includes("json")) try { err = JSON.parse(body.toString("utf8")) } catch {}
  return reply(r.status, err)
}, { lock: false })

async function register() {
  const url = await ownUrl()
  if (/^https?:\/\//.test(url)) join(url)
}
function join(url: string) {
  let cur: Item | null
  try { cur = plugin.readSettings() } catch { return }
  const list = Entries.parse(cur?.machines)
  const added = Words.parse(cur?.added).map(String)
  const id = slug(HOST)
  if (!id) return
  const listed = list.some((m) => String(m?.url ?? "").replace(/\/+$/, "") === url || String(m?.id ?? "").toLowerCase() === id)
  if (added.includes(id)) return
  plugin.saveSettings({ ...(cur ?? {}), machines: listed ? list : [...list, { id, label: HOST, url }], added: [...added, id] })
  plugin.forget()
}
plugin.exports.join = join
const first = setTimeout(() => { if (plugin.loaded) void register() }, 5000)
const hourly = setInterval(() => { if (plugin.loaded) void register() }, 3600 * 1000)
first.unref?.(); hourly.unref?.()
plugin.onUnload(() => { clearTimeout(first); clearInterval(hourly) })

const healthLog = plugin.dayLog("health", SampleRow)
const watching = watch()
let latest: Sample | null = null
function health(span: string): Report {
  let since: number
  try { since = Date.now() - duration(span) } catch (e) { throw new HTTPError(400, e instanceof Error ? e.message : String(e)) }
  const days: string[] = []
  for (let t = since; t < Date.now() + 86400_000; t += 86400_000) days.push(localDate(t))
  return report([...new Set(days)].flatMap((d) => healthLog.read(d)).filter((s) => s.t >= since).sort((a, b) => a.t - b.t), since)
}
async function sampleHealth() {
  if (!plugin.loaded || plugin.isOff()) return
  const s = await sample()
  if (!s) return
  latest = s
  healthLog.append(s.t, [s])
  healthLog.prune(KEEP_DAYS)
  for (const a of alerts(watching, s, HOST))
    await plugin.ask("inbox:event", null, { source: "machines", kind: "error", key: `health-${HOST}-${a.key}`, title: a.title, body: a.body })
}
if (process.env.UNION_TEST !== "1") {
  const sampler = setInterval(() => void sampleHealth().catch((e) => log.error("health sample", e)), EVERY)
  sampler.unref?.()
  plugin.onUnload(() => clearInterval(sampler))
}

plugin.op({
  id: "machines.health", cli: "machines health", kind: "read", owner: "This machine's processes",
  summary: "What has been hogging a machine and since when: load, memory pressure, swap, and processes that held high CPU or memory.",
  help: `Every server samples its machine once a minute (load, memory pressure, swap, the top processes by CPU and by
memory), kept a week on that machine. This lists what held a lot of CPU (50%+, 100 is one core) or memory (a tenth of
RAM) for 5+ samples, each with when it was first and last seen so. A process over 80% CPU for 10 min, or memory critical
as long, is also sent to the inbox, once in 6 hours.

  vau machines health
  vau machines health --since 6h
  vau machines health --machine studio --since 2d`,
  params: {
    since: { type: "string", default: "24h", description: "how far back: 30m, 6h, 7d" },
    machine: { type: "string", description: "another machine's id (Machines' list): its health, asked through this server" },
  },
  run: async ({ since, machine }, ctx) => {
    if (!machine) return health(since)
    const r = await ctx.api("GET", `machines/${encodeURIComponent(machine)}/machines/health?since=${encodeURIComponent(since)}`)
    return typeof r === "string" || Buffer.isBuffer(r) ? JSON.parse(String(r)) : r
  },
  text: (r: Report) => reportText(r),
})

plugin.block("machines", async () => {
  const ms = await machines()
  return section("Machines", bullets(ms.map((m) => `${m.label}${m.self ? " (this one)" : ""}: ${m.online
    ? ["online", m.host, m.version && `Union ${m.version}${m.commit ? ` (${m.commit})` : ""}`].filter(Boolean).join(", ")
    : `offline (${m.error})`}, ${m.url}`), "No machines yet: add them to .union/plugins/machines/data.json."))
})
