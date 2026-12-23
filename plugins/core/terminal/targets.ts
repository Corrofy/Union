import { z } from "zod"
import { byUser, OpError, type OpCtx, splitMachine } from "../../../core/plugins.ts"
import { SPLITS, type SplitTo } from "../../../core/splitto.ts"
import { allPanes, clean } from "../../../core/layout.ts"
import { TERMINAL_ID } from "./shared.ts"

const opt = { s: z.string().optional(), n: z.number().optional(), b: z.boolean().optional() }
export const Session = z.looseObject({ id: z.string(), process: z.string(), busy: opt.b, clients: z.number(), started: z.number(),
  title: opt.s, name: opt.s, cwd: opt.s, command: opt.s, cols: opt.n, rows: opt.n, activity: opt.n,
  starting: opt.b, external: opt.b, machine: opt.s, machineLabel: opt.s, backend: opt.s, pid: opt.n, via: opt.n })
export type Session = z.infer<typeof Session>
const Exit = z.object({ code: z.number(), signal: z.number(), at: z.number(), lost: opt.b })
export const Ended = z.looseObject({ id: z.string(), backend: z.string(), command: z.string(), name: opt.s, started: z.number(), exit: Exit })
export type Ended = z.infer<typeof Ended>
export const TabAt = z.object({ workspace: z.number(), tab: z.string() })
export type TabAt = z.infer<typeof TabAt>
export const Trouble = z.object({ since: z.number(), pid: z.number(), text: z.string() })
const Sessions = z.object({ sessions: z.array(Session), ended: z.array(Ended).optional(), starting: z.array(z.string()).optional(), trouble: Trouble.optional() })

export async function sessions(ctx: OpCtx, ended = false) {
  return Sessions.parse(await ctx.api("GET", `terminals/sessions${ended ? "?ended=1" : ""}`))
}

const Workspaces = z.looseObject({ workspaces: z.array(z.looseObject({ layout: z.unknown().optional() }).nullable()).optional() })
const Closed = z.looseObject({ closed: z.array(z.unknown()).optional() })

export async function tabsOf(ctx: OpCtx): Promise<Map<string, TabAt[]>> {
  const out = new Map<string, TabAt[]>()
  let ws: ({ layout?: unknown } | null)[] = []
  try { ws = Workspaces.parse(await ctx.api("GET", "workspaces")).workspaces ?? [] } catch (e) { if (!(e instanceof OpError)) throw e }
  ws.forEach((w, i) => {
    const l = clean(w?.layout)
    for (const p of l ? [l].flatMap(allPanes) : []) {
      const m = /^view:terminal\/(.+)$/.exec(p.to)
      if (m) out.set(m[1], [...(out.get(m[1]) ?? []), { workspace: i + 1, tab: p.id }])
    }
  })
  return out
}

export async function closeTabs(ctx: OpCtx, id: string): Promise<number> {
  try {
    const r = Closed.parse(await ctx.api("POST", "workspaces/close", { path: `view:terminal/${id}` }))
    return r.closed?.length ?? 0
  } catch (e) {
    if (e instanceof OpError) return 0
    throw e
  }
}

export const SPLIT = { type: "string", enum: [...SPLITS], description: "in a new pane on that side (right, left, down: below, up: above) of the current one, not a new tab" } as const

export async function show(ctx: OpCtx, to: string, split: SplitTo | null = null, did = "started a terminal") {
  const path = `view:terminal/${to}`
  try {
    if (byUser(ctx.who)) return void await ctx.ui({ action: "open", path, ...(split ? { split } : {}), newTab: !split })
    await ctx.ui({ action: "open", path, background: true })
    const who = ctx.who.label
    await ctx.ui({ action: "notify", text: `${who[0].toUpperCase()}${who.slice(1)} ${did}`, button: { label: "Show", open: path } })
  } catch (e) {
    if (e instanceof OpError && e.status === 409) throw new OpError(`no app window is open: open the app first (the terminal is running: vau terminal capture ${to})`, 409)
    throw e
  }
}

export async function target(ctx: OpCtx, raw: string | undefined, o: { ended?: boolean } = {}): Promise<[string, string]> {
  const given = String(raw ?? "").trim().replace(/^view:terminal\//, "")
  if (!given) throw new OpError("which terminal? give its id, its name or the end of its id (vau terminal lists them)")
  const [own, at] = splitMachine(given)
  if (at) return [own, at]
  const r = await sessions(ctx, o.ended)
  const all: { id: string; name?: string; ended?: boolean }[] = [...r.sessions, ...(r.ended ?? []).filter((e) => !r.sessions.some((s) => s.id === e.id)).map((e) => ({ id: e.id, name: e.name, ended: true }))]
  if (all.some((s) => s.id === own)) return [own, ""]
  const low = own.toLowerCase()
  const pick = (found: typeof all, how: string) => {
    const hits = found.some((s) => !s.ended) ? found.filter((s) => !s.ended) : found
    if (hits.length === 1) return hits[0].id
    if (hits.length > 1) throw new OpError(`'${own}' is ${hits.length} terminals' ${how}: ${hits.slice(0, 8).map((s) => s.id).join(", ")} (give more of its id)`, 409)
    return null
  }
  const id = pick(all.filter((s) => s.name?.toLowerCase() === low), "name")
    ?? (own.length >= 3 ? pick(all.filter((s) => s.id.endsWith(own)), "id ending") ?? pick(all.filter((s) => s.id.startsWith(own)), "id start") : null)
  if (id) return [id, ""]
  if (TERMINAL_ID.test(own)) return [own, ""]
  throw new OpError(`no terminal '${own}' here (vau terminal lists them)`, 404)
}

export async function shown(ctx: OpCtx, id: string, split: SplitTo | null = null, did?: string) {
  try { await show(ctx, id, split, did); return true } catch (e) { if (e instanceof OpError && e.status === 409) return false; throw e }
}
