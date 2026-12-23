import fs from "node:fs"
import type { Backend, Listed as Shell } from "./backend.ts"
import { closes, fresh, step, type Event } from "./state.ts"
import { TERMINAL_ID, plugin } from "./shared.ts"
import { backendOf } from "./backends.ts"
import { keepClosed } from "./start.ts"
import { listChanged } from "./list.ts"

export const terms = new Map<string, ReturnType<typeof fresh>>()
export const metas = new Map<string, Record<string, string>>()

export function endOf(id: string) {
  const t = terms.get(id), p = t?.phase
  return p?.state === "ended" ? { code: p.code, signal: p.signal, ...(p.lost ? { lost: true } : {}), at: t!.at } : null
}

export function apply(id: string, ev: Event) {
  if (!TERMINAL_ID.test(id)) return null
  const was = terms.get(id) ?? fresh(), t = step(was, ev, Date.now())
  if (t === was) return t
  terms.set(id, t)
  if (closes(t) !== closes(was)) keepClosed()
  if (terms.size > 500) {
    const old = [...terms].find(([k, x]) => k !== id && x.phase.state === "ended")?.[0] ?? terms.keys().next().value!
    terms.delete(old)
  }
  listChanged()
  return t
}

const metaOf = (id: string) => metas.get(id) ?? {}
export const nameOf = (id: string): string | undefined => metaOf(id).name
export async function setMeta(id: string, patch: Record<string, string | null>) {
  const next = { ...metaOf(id) }
  for (const [k, v] of Object.entries(patch)) if (v) next[k] = v; else delete next[k]
  metas.set(id, next)
  const b = await backendOf(id)
  if (b?.setMeta) await b.setMeta(id, patch)
  listChanged()
}

export const screenOf = (b: Pick<Backend, "capture">, id: string, lines: number) => b.capture(id, { format: "text", lines }).then((c) => c.text, () => "")

plugin.provide("terminal:state", (id: string) => (TERMINAL_ID.test(id) ? { state: terms.get(id)?.phase.state ?? "quiet" } : null))
plugin.provide("terminal:ended", (id: string) => (TERMINAL_ID.test(id) ? endOf(id) : null))
plugin.provide("terminal:screen", async (id: string, lines = 40) => {
  const b = TERMINAL_ID.test(id) ? await backendOf(id) : null
  return b ? screenOf(b, id, Math.min(Math.max(1, Math.trunc(lines) || 40), 200)) : ""
})

export function vaultDir() {
  try { return fs.realpathSync(plugin.vault.path) } catch { return plugin.vault.path }
}

export type { Shell }
