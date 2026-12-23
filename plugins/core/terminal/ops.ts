import { fmtAgo, OpError, type Plugin, quoted } from "../../../core/plugins.ts"
import { z } from "zod"
import { closeTabs, SPLIT, Ended, Session, sessions, shown, TabAt, tabsOf, target, Trouble } from "./targets.ts"

const Shown = Session.extend({ tabs: z.array(TabAt) })
const Listing = z.looseObject({ sessions: z.array(Shown), gone: z.array(z.object({ id: z.string(), tabs: z.array(TabAt) })).default([]),
  ended: z.array(Ended).optional(), trouble: Trouble.optional() })
type Listing = z.infer<typeof Listing>
const Sent = z.object({ at: z.number(), by: z.string(), text: z.string().optional(), keys: z.array(z.string()).optional() })
const Inputs = z.object({ inputs: z.array(Sent) })
const Got = z.union([Ended.extend({ ended: z.literal(true) }), Shown.extend({ inputs: z.array(Sent).optional(), ended: z.undefined().optional() })])
const Pressed = z.looseObject({ id: z.string(), keys: z.array(z.string()) })

const where = (tabs: TabAt[] | undefined) => (tabs?.length ? `tab in workspace ${[...new Set(tabs.map((t) => t.workspace))].join(", ")}` : "no tab")
const ID = { type: "string", required: true, description: "the terminal: its id, its name or the end of its id (vau terminal lists them)" } as const
const OWN = { type: "string", env: "UNION_TERMINAL", description: "the terminal: its id, its name or the end of its id (vau terminal lists them); left out, the one you run in (UNION_TERMINAL)" } as const
const WAITS = ["exit", "quiet"] as const

const Exit = z.looseObject({ code: z.number(), signal: z.number(), lost: z.boolean().optional() })
const Waited = z.looseObject({ id: z.string().optional(), met: z.string().nullish(), matched: z.string().optional(), timedOut: z.boolean().optional(),
  waited: z.number().optional(), for: z.array(z.string()).optional(), exit: Exit.nullish() })
type Waited = z.infer<typeof Waited>
const Typed = Waited.extend({ enter: z.boolean().optional() })
const Named = z.looseObject({ id: z.string().optional(), name: z.string().nullish() })
const Closed = z.looseObject({ id: z.string().optional(), closedTabs: z.number().optional() })
const Captured = z.looseObject({ text: z.string().optional() })
const how = (e: z.infer<typeof Exit> | null | undefined) => (!e ? "how is unknown" : e.lost ? "lost: its terminal server went away, so how is unknown" : e.signal ? `signal ${e.signal}` : `exit code ${e.code}`)
const waited = (r: Waited) => r.met === "exit" ? `${r.id} ended (${how(r.exit)}) after ${r.waited} s.`
  : r.met === "match" ? `${r.id} shows ${quoted(r.matched, 80)} after ${r.waited} s.`
  : r.met === "quiet" ? `${r.id} went quiet after ${r.waited} s.`
  : r.exit ? `${r.id} ended (${how(r.exit)}) before it was ${(r.for ?? []).join(" or ")}.`
  : `Still not ${(r.for ?? []).join(" or ")} after ${r.waited} s: ${r.id} is ${r.met ?? "running"}.`
const ago = (t: number) => { const a = fmtAgo(t, { short: true }); return a === "now" ? "just now" : `${a} ago` }
const row = (s: Session & { tabs?: TabAt[] }) => `${s.id}  ${s.process || "-"}${s.name ? `  named "${s.name}"` : ""}${s.title ? `  "${s.title}"` : ""}  ${ago(s.started)}, ${where(s.tabs)}${s.backend === "pty" ? " (in the server: a restart ends it)" : ""}${s.via ? ` (held by the older terminal server, pid ${s.via}, which ends after its last)` : ""}`
const newTerminalId = () => Array.from({ length: 8 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("")

export function terminalOps(plugin: Plugin) {
  plugin.op({
    owner: "the terminal",
    id: "terminal.list",
    cli: "terminal",
    summary: "The app's terminals: each session, tabs whose session is gone, and optionally ended sessions.",
    kind: "read",
    params: { ended: { type: "boolean", description: "the terminals that ended in the last hour too, with how" } },
    run: async ({ ended }, ctx) => {
      const [ss, tabs] = await Promise.all([sessions(ctx, !!ended), tabsOf(ctx)])
      const live = new Set([...ss.sessions.map((s) => s.id), ...(ss.starting ?? [])])
      const gone = [...tabs].filter(([t]) => !t.includes("@") && !live.has(t)).map(([t, at]) => ({ id: t, tabs: at }))
      return {
        sessions: ss.sessions.map((s) => ({ ...s, tabs: tabs.get(s.id) ?? [] })),
        gone,
        ...(ended ? { ended: ss.ended ?? [] } : {}),
        ...(ss.trouble ? { trouble: ss.trouble } : {}),
      } satisfies Listing
    },
    text: (r) => {
      const rows = r.sessions.map(row)
      const gone = r.gone.map((o) => `${o.id}  gone, ${where(o.tabs)} (a new shell when shown)`)
      const ended = (r.ended ?? []).map((e) => `${e.id}  ${e.command || "-"}${e.name ? `  named "${e.name}"` : ""}  ended ${ago(e.exit.at)} (${how(e.exit)})`)
      const t = r.trouble
      const trouble = t ? `${t.text[0].toUpperCase()}${t.text.slice(1)} (${ago(t.since)}), so they aren't listed here. vau errors says more.\n\n` : ""
      return trouble + (rows.length ? rows.join("\n") : "(no terminal sessions)") + (gone.length ? `\n\nTabs with no session:\n${gone.join("\n")}` : "") +
        (ended.length ? `\n\nEnded lately:\n${ended.join("\n")}` : "")
    },
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.get",
    cli: "terminal get",
    summary: "One terminal: what runs in it, its folder, command, size, name, tabs, or how it ended.",
    kind: "read",
    params: { id: OWN },
    args: ["id"],
    run: async ({ id }, ctx) => {
      if (!id) throw new OpError("which terminal? give its id (vau terminal lists them): you don't run in one of the app's (no UNION_TERMINAL)")
      const [t] = await target(ctx, id, { ended: true })
      const [r, tabs] = await Promise.all([sessions(ctx, true), tabsOf(ctx)])
      const s = r.sessions.find((x) => x.id === t)
      if (s) {
        const inputs = Inputs.parse(await ctx.api("GET", `terminals/${encodeURIComponent(t)}/inputs`).catch(() => ({ inputs: [] }))).inputs
        return Got.parse({ ...s, tabs: tabs.get(t) ?? [], inputs })
      }
      const e = r.ended?.find((x) => x.id === t)
      if (e) return Got.parse({ ...e, ended: true })
      throw new OpError(`no terminal '${t}' runs, and none by that id ended in the last hour (vau terminal lists them)`, 404)
    },
    text: (r) => {
      if (r.ended) return `${r.id}  ${r.command || "-"}${r.name ? `  named "${r.name}"` : ""}  ended ${ago(r.exit.at)} (${how(r.exit)})`
      const s = r
      const sent = (r.inputs ?? []).slice(-3).map((x) => `  ${ago(x.at)} by ${x.by}: ${x.text ? quoted(x.text, 60) : ""}${x.keys ? ` ${x.keys.join(" ")}` : ""}`)
      return [row(s), ...[s.pid && `pid: ${s.pid}`, s.command && `runs: ${s.command}`, s.cwd && `in: ${s.cwd}`, s.cols && `size: ${s.cols}x${s.rows}`,
        `clients: ${s.clients}`, s.activity && `last activity: ${ago(s.activity)}`, sent.length && `sent lately:\n${sent.join("\n")}`].filter(Boolean)].join("\n")
    },
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.start",
    cli: "terminal start",
    summary: "Start a terminal in the background, no tab: a shell or a command; answers its id.",
    kind: "write",
    lock: false,
    params: {
      command: { type: "string", description: "a shell command to run: the terminal ends when it does, with its exit code" },
      name: { type: "string", description: "its name (at most 80 characters)" },
      cwd: { type: "string", description: "the folder it starts in, a full path (default: the vault's)" },
      wait: { type: "boolean", description: "with command: wait for it to end, and answer its exit code and last lines" },
      timeout: { type: "number", minimum: 0, maximum: 3600, default: 600, description: "with wait, seconds to wait at most" },
      open: { type: "boolean", description: "show its tab in the user's window too" },
    },
    run: async ({ command, name, cwd, wait, timeout, open }, ctx) => {
      if (wait && !command) throw new OpError("`wait` is for a `command`: a shell doesn't end by itself")
      const id = newTerminalId()
      const body = { ...(command ? { command } : {}), ...(name ? { name } : {}), ...(cwd ? { cwd } : {}) }
      await ctx.api("POST", `terminals/${id}`, Object.keys(body).length ? body : undefined)
      const isShown = open ? await shown(ctx, id) : false
      if (!wait) return { id, ...(command ? { command } : {}), ...(name ? { name } : {}), shown: isShown, waited: false }
      const w = Waited.parse(await ctx.api("POST", `terminals/${encodeURIComponent(id)}/wait`, { for: ["exit"], timeout }))
      const c = Captured.parse(await ctx.api("GET", `terminals/${encodeURIComponent(id)}/capture?lines=60`).catch(() => ({ text: "" })))
      return { id, command, ...(name ? { name } : {}), shown: isShown, waited: true, ...w, output: String(c.text ?? "") }
    },
    text: (r) => !r.waited
      ? `Started ${r.id}${r.command ? ` running ${quoted(r.command, 60)}` : ""}${r.name ? `, named "${r.name}"` : ""}${r.shown ? ", its tab open" : ""}.`
      : `${"output" in r && r.output ? `${r.output}\n\n` : ""}${"timedOut" in r && r.timedOut ? `Still running after ${r.waited} s: ${r.id}` : `${r.id} ended (${how("exit" in r ? r.exit : null)}) after ${r.waited} s`}.`,
    did: ({ command }) => ({ action: "run", text: command ? `Started ${quoted(command, 60)} in a terminal` : "Started a terminal" }),
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.open",
    cli: "terminal open",
    summary: "Open a new terminal in a tab of the user's window.",
    kind: "write",
    lock: false,
    params: {
      cwd: { type: "string", description: "the folder it starts in, a full path (default: the vault's)" },
      split: SPLIT,
    },
    run: async ({ cwd, split }, ctx) => {
      const t = newTerminalId()
      await ctx.api("POST", `terminals/${t}`, cwd ? { cwd } : undefined)
      return { id: t, shown: await shown(ctx, t, split ?? null) }
    },
    text: (r) => `Opened ${r.id}${r.shown ? "" : ` in the background: no app window is open, so no tab (vau terminal capture ${r.id} reads it)`}.`,
    did: () => ({ action: "run", text: "Opened a terminal" }),
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.capture",
    cli: "terminal capture",
    summary: "What a terminal shows: its screen and lines above it, as text, vt, or html.",
    kind: "read",
    exact: true,
    params: {
      id: ID,
      lines: { type: "integer", minimum: 1, description: "how many lines, the last ones (default: its screen)" },
      all: { type: "boolean", description: "all it keeps (its whole history)" },
      format: { type: "string", enum: ["text", "vt", "html"], default: "text", description: "text, vt, or html" },
    },
    args: ["id"],
    run: async ({ id, lines, all, format }, ctx) => {
      const [t] = await target(ctx, id, { ended: true })
      const q = new URLSearchParams({ format, ...(all ? { lines: "all" } : lines ? { lines: String(lines) } : {}) })
      return Captured.parse(await ctx.api("GET", `terminals/${encodeURIComponent(t)}/capture?${q}`))
    },
    text: (r) => r.text ?? "",
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.wait",
    cli: "terminal wait",
    summary: "Wait until a terminal ends, goes quiet, or shows a pattern.",
    kind: "read",
    params: {
      id: ID,
      for: { type: "array", items: { type: "string", enum: [...WAITS] }, description: "what ends the wait: exit or quiet (default: exit)" },
      timeout: { type: "number", minimum: 0, maximum: 3600, default: 600, description: "seconds to wait at most" },
      quiet: { type: "number", minimum: 0.2, maximum: 600, default: 2, description: "with for quiet: seconds without output that count as quiet" },
      match: { type: "string", description: "a regular expression its screen comes to show" },
    },
    args: ["id"],
    run: async ({ id, for: wants, timeout, quiet, match }, ctx) => {
      const [t] = await target(ctx, id, { ended: true })
      const body = { ...(wants?.length ? { for: wants } : {}), timeout, quiet, ...(match ? { match } : {}) }
      return { id: t, ...Waited.parse(await ctx.api("POST", `terminals/${encodeURIComponent(t)}/wait`, body)) }
    },
    text: waited,
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.send",
    cli: "terminal send",
    summary: "Type text into a terminal, then Enter unless --no-enter; optionally wait.",
    kind: "write",
    lock: false,
    params: {
      id: ID,
      text: { type: "string", stdin: true, description: "what to type" },
      enter: { type: "boolean", default: true, description: "press Enter after it (--no-enter: don't)" },
      wait: { type: "boolean", description: "then wait for the terminal to end or go quiet" },
      timeout: { type: "number", minimum: 0, maximum: 3600, default: 600, description: "with wait, seconds to wait at most" },
    },
    args: ["id", "text"],
    run: async ({ id, text, enter, wait, timeout }, ctx) => {
      const [t] = await target(ctx, id)
      if (!text && !enter) throw new OpError("give the text to type")
      const r = Typed.parse(await ctx.api("POST", `terminals/${encodeURIComponent(t)}/send`, { text: text ?? "", enter }))
      return Typed.parse(wait ? { ...r, ...Waited.parse(await ctx.api("POST", `terminals/${encodeURIComponent(t)}/wait`, { timeout })) } : r)
    },
    text: (r, p) => `Typed into ${r.id}${p.text ? `: ${p.text.length > 60 ? `${p.text.slice(0, 60)}…` : p.text}` : ""}${r.enter ? " (Enter)" : ""}.` + (p.wait ? ` ${waited(r)}` : ""),
    did: ({ id, text }) => ({ action: "run", text: `Typed ${quoted(text, 60)} into the terminal ${id}` }),
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.key",
    cli: "terminal key",
    summary: "Press keys in a terminal by name.",
    kind: "write",
    lock: false,
    params: {
      id: ID,
      keys: { type: "array", items: { type: "string" }, commas: false, required: true, description: "the keys, in order (C-c, Enter, Up...)" },
    },
    args: ["id", "keys"],
    run: async ({ id, keys }, ctx) => {
      const [t] = await target(ctx, id)
      if (!keys?.length) throw new OpError("which keys? Enter, C-c, Up...")
      return Pressed.parse(await ctx.api("POST", `terminals/${encodeURIComponent(t)}/send`, { keys }))
    },
    text: (r) => `Pressed ${r.keys.join(" ")} in ${r.id}.`,
    did: ({ id, keys }) => ({ action: "run", text: `Pressed ${(keys ?? []).join(" ")} in the terminal ${id}` }),
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.rename",
    cli: "terminal rename",
    summary: "Name a terminal session; empty name clears it.",
    kind: "write",
    lock: false,
    params: { id: OWN, name: { type: "string", default: "", description: "its name, at most 80 characters; empty clears it" } },
    args: ["id", "name"],
    run: async ({ id, name }, ctx) => {
      if (!id) throw new OpError("which terminal? give its id (vau terminal lists them): you don't run in one of the app's")
      const [t] = await target(ctx, id)
      return Named.parse(await ctx.api("POST", `terminals/${encodeURIComponent(t)}/name`, { name: name ?? "" }))
    },
    text: (r) => (r.name ? `Named ${r.id} "${r.name}".` : `${r.id} goes by its program's title again.`),
    did: ({ id, name }) => ({ action: "ui", text: name ? `Named the terminal ${id ?? ""} ${quoted(name, 60)}` : `Took the name off the terminal ${id ?? ""}` }),
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.end",
    cli: "terminal end",
    summary: "End a terminal session and close its tabs unless keepTabs is set.",
    kind: "destructive",
    params: { id: OWN, keepTabs: { type: "boolean", description: "leave its tabs open, saying the session ended" } },
    args: ["id"],
    run: async ({ id, keepTabs }, ctx) => {
      if (!id) throw new OpError("which terminal? give its id (vau terminal lists them): you don't run in one of the app's")
      const [t] = await target(ctx, id)
      const r = Closed.parse(await ctx.api("DELETE", `terminals/${encodeURIComponent(t)}${keepTabs ? "?keep=1" : ""}`))
      return { ...r, closedTabs: keepTabs ? 0 : await closeTabs(ctx, t) }
    },
    text: (r) => `Ended ${r.id}${r.closedTabs ? `, closed its tab${r.closedTabs === 1 ? "" : "s"}` : ""}.`,
    did: ({ id }) => ({ action: "delete", text: `Ended the terminal ${id}` }),
  })

  plugin.op({
    owner: "the terminal",
    id: "terminal.tidy",
    cli: "terminal tidy",
    summary: "Close tabs whose terminal session is gone.",
    kind: "write",
    params: { id: { type: "string", description: "only this terminal's tabs" } },
    run: async ({ id }, ctx) => {
      const [ss, tabs] = await Promise.all([sessions(ctx), tabsOf(ctx)])
      const live = new Set([...ss.sessions.map((s) => s.id), ...(ss.starting ?? [])])
      const dead = [...tabs.keys()].filter((t) => !t.includes("@") && !live.has(t) && (!id || t === id))
      let closed = 0
      for (const t of dead) closed += await closeTabs(ctx, t)
      return { closed: dead, tabs: closed }
    },
    text: (r) => (r.closed.length ? `Closed ${r.tabs} tab${r.tabs === 1 ? "" : "s"} of gone sessions: ${r.closed.join(", ")}.` : "No tabs of gone sessions."),
    did: () => ({ action: "ui", text: "Closed the tabs of terminals that are gone" }),
  })
}
