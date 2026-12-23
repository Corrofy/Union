// The sandboxed page's runtime: its document database, shared state, storage and vault reads.

type Doc = Record<string, unknown>
type DbQuery = { coll: string; where: [string, string, unknown][]; order: [string, "asc" | "desc"] | null; limit: number | null }

export function queryDocs(docs: Map<string, Doc>, q: DbQuery): string[] {
  const depth = q.coll.split("/").length + 1
  const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const cmp = (a: any, b: any) => {
    const ta = typeof a, tb = typeof b
    if (ta !== tb) return ta < tb ? -1 : 1
    return a < b ? -1 : a > b ? 1 : 0
  }
  const test = (v: any, op: string, x: any) => {
    if (op === "==") return eq(v, x)
    if (op === "!=") return v !== undefined && !eq(v, x)
    if (op === "in") return Array.isArray(x) && x.some((y) => eq(v, y))
    if (op === "not-in") return v !== undefined && Array.isArray(x) && !x.some((y) => eq(v, y))
    if (op === "array-contains") return Array.isArray(v) && v.some((y) => eq(y, x))
    if (v === undefined || v === null || typeof v !== typeof x) return false
    const c = cmp(v, x)
    return op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === ">" ? c > 0 : op === ">=" ? c >= 0 : false
  }
  let out = [...docs.keys()].filter((p) => p.startsWith(q.coll + "/") && p.split("/").length === depth)
    .filter((p) => q.where.every(([f, op, x]) => test(docs.get(p)![f], op, x)))
    .sort((a, b) => (a < b ? -1 : 1))
  if (q.order) {
    const [f, dir] = q.order
    out = out.map((p, i) => ({ p, i, v: docs.get(p)![f] })).sort((a, b) => {
      const ma = a.v === undefined, mb = b.v === undefined
      if (ma || mb) return ma === mb ? a.i - b.i : ma ? 1 : -1
      return (dir === "desc" ? -cmp(a.v, b.v) : cmp(a.v, b.v)) || a.i - b.i
    }).map((x) => x.p)
  }
  return q.limit ? out.slice(0, q.limit) : out
}

type Io = {
  ask: (op: string, args: Record<string, unknown>, onEvent?: (x: any) => void) => Promise<any> & { id: number }
  post: (m: Record<string, unknown>) => void
  listen: (type: string, fn: (d: any) => void) => void
}
export type RuntimeCfg = { framed: boolean; outside: boolean; path: string; version: number
  data: { db: Record<string, Doc>; storage: { shared: Record<string, string>; personal: Record<string, string> } }
  name: string }

export function pageRuntime(cfg: RuntimeCfg, io: Io, queryDocs: (docs: Map<string, Doc>, q: DbQuery) => string[]) {
  const w = window as any
  const fail = (code: string, message: string, more: Record<string, unknown> = {}) => Promise.reject({ code, message, ...more })
  const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype
  const live = cfg.framed && !cfg.outside
  const later = (f: () => void) => setTimeout(f, 0)

  const docs = new Map<string, Doc>(Object.entries(cfg.data.db))
  const SEG = /^[A-Za-z0-9_\-.~:@+]+$/
  const check = (p: unknown, even: boolean) => {
    if (typeof p !== "string") throw new TypeError(`a path is a string (got ${typeof p}): did you await user.id()?`)
    const s = p.split("/")
    if (new TextEncoder().encode(p).length > 1000 || s.length > 16) throw new TypeError(`path '${p}' is over 1000 bytes or 16 segments`)
    for (const x of s) if (!SEG.test(x) || x === "." || x === ".." || new TextEncoder().encode(x).length > 200) throw new TypeError(`path '${p}': segment '${x}' isn't letters, digits and _ - . ~ : @ +`)
    if ((s.length % 2 === 0) !== even) throw new TypeError(`path '${p}' has ${s.length} segments: a document has an even number, a collection an odd one`)
    return p
  }
  const META = Object.freeze({ fromCache: false, hasPendingWrites: false })
  const snaps = new Map<string, { body: Doc | undefined; snap: any }>()
  const snapOf = (p: string) => {
    const body = docs.get(p), hit = snaps.get(p)
    if (hit && hit.body === body) return hit.snap
    const id = p.slice(p.lastIndexOf("/") + 1)
    const frozen = body && deepFreeze(JSON.parse(JSON.stringify(body)))
    const snap = Object.freeze({ id, exists: !!body, data: () => frozen, metadata: META })
    snaps.set(p, { body, snap })
    return snap
  }
  function deepFreeze(x: any) { if (x && typeof x === "object") { Object.values(x).forEach(deepFreeze); Object.freeze(x) } return x }
  const listeners = new Set<() => void>()
  const changed = () => listeners.forEach((f) => { try { f() } catch (e) { console.error(e) } })
  const dbErr = (code: string, message: string) => ({ code, message })
  const write = (path: string, body: Doc | null) => {
    if (!live) return fail("not_granted", "this view keeps no data")
    if (body) {
      let text: string
      try { text = JSON.stringify(body) } catch { return fail("invalid_argument", "a document is plain JSON") }
      if (text.length > 262144) return fail("invalid_argument", "a document is at most 256 KiB")
      docs.set(path, JSON.parse(text))
    } else docs.delete(path)
    changed()
    return io.ask("db", { writes: [{ path, data: body ? docs.get(path) : null }] }).then(() => undefined, (e: any) => Promise.reject(dbErr("unavailable", e?.message ?? "couldn't save")))
  }
  const merge = (a: any, b: any): any => {
    const out = { ...a }
    for (const [k, v] of Object.entries(b)) out[k] = plain(v) && plain(a?.[k]) ? merge(a[k], v) : v
    return out
  }
  let subs = 0
  const subscribe = (deliver: () => boolean, error?: (e: unknown) => void) => {
    if (subs >= 64) { later(() => error ? error(dbErr("resource_exhausted", "at most 64 subscriptions")) : reportError(new Error("db: at most 64 subscriptions"))); return () => {} }
    subs++
    let on = true
    const f = () => { if (on) deliver() }
    listeners.add(f)
    later(f)
    return () => { if (on) { on = false; subs--; listeners.delete(f) } }
  }
  const docRef = (path: string): any => {
    check(path, true)
    return Object.freeze({
      id: path.slice(path.lastIndexOf("/") + 1), path,
      get: () => Promise.resolve(snapOf(path)),
      set: (data: unknown) => (plain(data) ? write(path, data) : fail("invalid_argument", "set() takes an object")),
      update: (data: unknown) => (!plain(data) ? fail("invalid_argument", "update() takes an object")
        : !docs.has(path) ? fail("invalid_argument", `no document at ${path} to update`) : write(path, merge(docs.get(path), data))),
      delete: () => write(path, null),
      acquire: (opts: any) => {
        const ttl = Math.min(Math.max(Number(opts?.ttlMs) || 30000, 1000), 600000)
        const done = { acquired: true, version: Date.now(), expiresAt: new Date(Date.now() + ttl).toISOString(), holder: String(opts?.holder ?? "") }
        return plain(opts?.data) ? write(path, merge(docs.get(path) ?? {}, opts.data)).then(() => done) : Promise.resolve(done)
      },
      onSnapshot: (next: (s: unknown) => void, error?: (e: unknown) => void) => {
        let last: unknown = null
        return subscribe(() => { const s = snapOf(path); if (s === last) return false; last = s; next(s); return true }, error)
      },
      collection: (sub: string) => collRef(`${path}/${sub}`),
    })
  }
  const OPS = ["==", "!=", "<", "<=", ">", ">=", "in", "not-in", "array-contains"]
  const query = (q: DbQuery): any => {
    const more = (x: Partial<DbQuery>) => query({ ...q, ...x })
    const run = () => queryDocs(docs, q).map(snapOf)
    const snapshot = (list: any[], before: any[] | null) => Object.freeze({
      docs: list, size: list.length, empty: !list.length, metadata: META,
      docChanges: () => {
        const prev = before ?? []
        const out: any[] = []
        prev.forEach((d, i) => { if (!list.some((x) => x.id === d.id)) out.push({ type: "removed", doc: d, oldIndex: i, newIndex: -1 }) })
        list.forEach((d, i) => {
          const j = prev.findIndex((x) => x.id === d.id)
          if (j < 0) out.push({ type: "added", doc: d, oldIndex: -1, newIndex: i })
          else if (prev[j] !== d || j !== i) out.push({ type: "modified", doc: d, oldIndex: j, newIndex: i })
        })
        return out
      },
    })
    return Object.freeze({
      where: (field: string, op: string, value: unknown) => {
        if (!OPS.includes(op) || q.where.length >= 10) throw new TypeError(`where(): '${op}' isn't an operator, or over 10 filters`)
        return more({ where: [...q.where, [field, op, value]] })
      },
      orderBy: (field: string, dir: "asc" | "desc" = "asc") => more({ order: [field, dir === "desc" ? "desc" : "asc"] }),
      limit: (n: number) => more({ limit: Math.max(1, Math.min(1000, Math.floor(n))) }),
      get: () => Promise.resolve(snapshot(run(), null)),
      onSnapshot: (next: (s: unknown) => void, error?: (e: unknown) => void) => {
        let last: any[] | null = null
        return subscribe(() => {
          const now = run()
          if (last && now.length === last.length && now.every((d, i) => d === last![i])) return false
          const s = snapshot(now, last)
          last = now
          next(s)
          return true
        }, error)
      },
    })
  }
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[b % 62]).join("")
  const collRef = (path: string): any => {
    check(path, false)
    const q = query({ coll: path, where: [], order: null, limit: null })
    return Object.freeze({ ...q, path,
      doc: (id?: string) => docRef(`${path}/${id ?? newId()}`),
      add: (data: unknown) => { const r = docRef(`${path}/${newId()}`); return r.set(data).then(() => r) },
    })
  }
  const db = Object.freeze({ doc: docRef, collection: collRef })
  io.listen("db", (d) => {
    for (const x of d.writes ?? []) { if (x.data) docs.set(x.path, x.data); else docs.delete(x.path) }
    changed()
  })

  const ME = "u_owner"
  const name = cfg.name || "You"
  const color = "#d97757"
  const avatar = (n: string) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="${color}"/><text x="32" y="41" font-family="system-ui" font-size="26" fill="#fff" text-anchor="middle">${(n[0] || "?").toUpperCase().replace(/[<&]/g, "")}</text></svg>`)
  const profile = (id: string) => Object.freeze(id === ME ? { id, name, avatarUrl: avatar(name), color, email: null, isMe: true, guest: false }
    : { id, name: "", avatarUrl: avatar("?"), color: "#8e8e93", email: null, isMe: false, guest: false })
  const user = Object.freeze({
    isOwner: () => Promise.resolve(true), canEdit: () => Promise.resolve(true), can: () => Promise.resolve(true),
    id: () => Promise.resolve(ME), name: () => Promise.resolve(name), avatarUrl: () => Promise.resolve(avatar(name)), email: () => Promise.resolve(null),
    me: () => Promise.resolve(Object.freeze({ id: ME, name, avatarUrl: avatar(name), color, email: null, isOwner: true, canEdit: true })),
    profiles: (ids: readonly string[] | string) => Promise.resolve(Object.fromEntries([...new Set(typeof ids === "string" ? [ids] : [...ids])].map((id) => [id, profile(String(id))]))),
    search: (q: string) => Promise.resolve(!q || name.toLowerCase().includes(String(q).toLowerCase()) ? [profile(ME)] : []),
  })

  const artifact = Object.freeze({
    publish: (x: unknown) => {
      if (!live) return fail("not_granted", "this view can't save the page")
      if (typeof x !== "string") return fail("capability_disabled", "only a whole page can be published here (publish(html))")
      if (!/^\s*<!doctype html/i.test(x)) return fail("invalid_content", "a page starts with <!doctype html>")
      if (x.length > 16 << 20) return fail("too_large", "the page is over 16 MB")
      return io.ask("publish", { html: x, version: cfg.version }).then((r: any) => ({ version: String(r.version) }),
        (e: any) => Promise.reject({ code: e?.code ?? "upstream_error", message: e?.message ?? "couldn't save", ...(e?.live ? { live: e.live } : {}) }))
    },
    edit: () => fail("invalid_content", "this artifact isn't a live doc"),
    sync: () => fail("invalid_content", "this artifact isn't a live doc"),
    metadata: (refs: readonly string[]) => Promise.resolve(Object.fromEntries([...refs].map((r) => {
      const id = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(String(r))?.[1].toLowerCase() ?? ""
      return [r, { id, title: "", type: null }]
    }))),
  })

  const EXTS = "gif png jpg jpeg webp mp4 webm mov txt json md docx pptx epub csv ttf html svg pdf xlsx zip".split(" ")
  const downloads = Object.freeze({
    save: (r: any) => {
      if (!plain(r) || typeof r.filename !== "string" || r.filename.length > 512 || r.data === undefined || r.data === null) return fail("bad_request", "save({filename, data})")
      const file = r.filename.replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202f\ufeff]/g, "").replace(/\s+/g, " ").replace(/[/\\]/g, "-").trim()
      const ext = /\.([a-z0-9]+)$/i.exec(file)?.[1].toLowerCase()
      if (!ext || !EXTS.includes(ext)) return fail("rejected_extension", `.${ext ?? ""} files can't be saved`)
      const blob = r.data instanceof Blob ? r.data : new Blob([r.data as BlobPart])
      if (!blob.size) return fail("bad_request", "data is empty")
      const a = document.createElement("a")
      a.href = URL.createObjectURL(blob)
      a.download = file
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
      return Promise.resolve({ status: "saved" })
    },
  })

  const served: Record<string, unknown> = live ? { db, artifact, self: artifact, user, downloads } : {}
  const stateOf = (n: string) => (n === "permissions" || !(n in served) ? "unavailable" : "granted")
  const permissions = Object.freeze({
    state: (n?: string) => Promise.resolve(n === undefined ? Object.fromEntries(Object.keys(served).map((k) => [k, stateOf(k)])) : stateOf(String(n))),
    request: async (names?: readonly string[]) => {
      const list = names ? [...names].map(String) : Object.keys(served)
      return Object.fromEntries(list.filter((k) => names || stateOf(k) !== "unavailable").map((k) => [k, stateOf(k)]))
    },
    manage: () => fail("unavailable", "there's no permissions panel here"),
  })
  if (live) served.permissions = permissions

  const kept = { true: new Map(Object.entries(cfg.data.storage.shared)), false: new Map(Object.entries(cfg.data.storage.personal)) }
  const save = (shared: boolean, key: string, value: string | null) =>
    live ? io.ask("storage", { writes: [{ shared, key, value }] }).catch((e: any) => Promise.reject(new Error(e?.message ?? "couldn't save"))) : Promise.resolve()
  const keptOf = (shared: boolean) => (shared ? kept.true : kept.false)
  const keyOf = (k: unknown) => { if (typeof k !== "string" || !k) throw new Error("a key is a non-empty string"); return k }
  const storage = Object.freeze({
    get: async (key: string, shared = false) => {
      const k = keyOf(key), m = keptOf(!!shared)
      return m.has(k) ? { key: k, value: m.get(k)!, shared: !!shared } : null
    },
    set: async (key: string, value: unknown, shared = false) => {
      const k = keyOf(key), v = typeof value === "string" ? value : JSON.stringify(value)
      keptOf(!!shared).set(k, v)
      await save(!!shared, k, v)
      return { key: k, value: v, shared: !!shared }
    },
    delete: async (key: string, shared = false) => {
      const k = keyOf(key)
      keptOf(!!shared).delete(k)
      await save(!!shared, k, null)
      return { key: k, deleted: true, shared: !!shared }
    },
    list: async (prefix = "", shared = false) => ({ keys: [...keptOf(!!shared).keys()].filter((k) => k.startsWith(prefix ?? "")).sort(), prefix: prefix ?? "", shared: !!shared }),
  })
  io.listen("storage", (d) => {
    for (const x of d.writes ?? []) { const m = keptOf(!!x.shared); if (x.value === null) m.delete(x.key); else m.set(x.key, x.value) }
  })
  try { Object.defineProperty(w, "storage", { value: storage, configurable: true }) } catch {}
}
