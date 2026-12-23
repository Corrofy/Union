import { strip } from "./describe.ts"
import { between, changes, naming } from "./events.ts"
import { actionsOf, type ActivityEvent, type ActivityList, type ActivitySummary } from "./model.ts"
import { DAY, HOUR, plugin, settings } from "./store.ts"

plugin.provide("activity:changes", changes)

export function query(q: Record<string, string>): ActivityList {
  const limit = Math.min(500, Math.max(1, Number(q.limit) || 50))
  const before = Number(q.before) || Infinity
  const since = Number(q.since) || Date.now() - settings().keep * DAY
  const pathQ = q.path ? strip(q.path) : ""
  const acts = actionsOf(q.action)
  const at = (e: ActivityEvent) => e.last ?? e.t
  const all = between(since).filter((e) => at(e) < before &&
    (!q.actor || e.actor.kind === q.actor) && (!acts || acts.has(e.action)) && (!q.name || e.actor.name === q.name) &&
    (!pathQ || (e.paths ?? []).some((p) => strip(p) === pathQ)))
  all.sort((a, b) => at(a) - at(b))
  return { events: all.slice(-limit).reverse(), total: all.length }
}

plugin.route("GET", "activity", async (req) => {
  if (req.query.settled && naming.size) await Promise.race([Promise.all(naming), new Promise((r) => setTimeout(r, 3000))])
  return query(req.query)
})

export function summary(days: number): ActivitySummary {
  const now = Date.now()
  const bucket = days <= 1 ? "hour" : "day"
  const size = bucket === "hour" ? HOUR : DAY
  const n = bucket === "hour" ? 24 : days
  let start: number
  if (bucket === "hour") start = Math.floor(now / HOUR) * HOUR - (n - 1) * HOUR
  else { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (n - 1)); start = +d }
  const list = between(start)
  const buckets = Array.from({ length: n }, (_, i) => ({ t: bucket === "hour" ? start + i * size : +new Date(new Date(start).setDate(new Date(start).getDate() + i)), you: 0, other: 0 }))
  const actors = new Map<string, ActivitySummary["actors"][number]>()
  const files = new Map<string, ActivitySummary["files"][number]>()
  for (const e of list) {
    const c = e.count ?? 1
    let i = buckets.length - 1
    while (i > 0 && buckets[i].t > e.t) i--
    const b = buckets[i]
    if (e.actor.kind === "you") b.you += c; else b.other += c
    const k = `${e.actor.kind}\0${e.actor.name}`
    const a = actors.get(k) ?? { kind: e.actor.kind, name: e.actor.name, n: 0, last: 0 }
    a.n += c
    a.last = Math.max(a.last, e.last ?? e.t)
    actors.set(k, a)
    if (e.action === "read" || e.action === "search" || e.action === "open") continue
    for (const p of e.paths ?? []) {
      if (p.startsWith(".union/")) continue
      const f = files.get(p) ?? { path: p, n: 0, last: 0, actors: [] }
      f.n += c
      f.last = Math.max(f.last, e.last ?? e.t)
      if (!f.actors.includes(e.actor.name)) f.actors.push(e.actor.name)
      files.set(p, f)
    }
  }
  return { since: start, total: list.reduce((s, e) => s + (e.count ?? 1), 0), bucket, buckets,
    actors: [...actors.values()].sort((a, b) => b.n - a.n),
    files: [...files.values()].sort((a, b) => b.n - a.n || b.last - a.last).slice(0, 12) }
}

plugin.route("GET", "activity/summary", (req) => summary(Math.min(31, Math.max(1, Number(req.query.days) || 1))))
