import fs from "node:fs"
import path from "node:path"
import type { Any, VaultTest } from "./harness.ts"

export default async ($: VaultTest) => {
  const { VAULT, api, app, check, exists, read, vault, write } = $
  // Ops keep the request they came in: the routes they call see it, so owner-only routes and ops refuse anyone else.
  {
    const stranger = { headers: { host: "vault.example.ts.net", "tailscale-user-login": "stranger@example.com" }, socket: { remoteAddress: "100.64.0.9" } } as Any
    const refused = async (id: string, params: Any) => app.runOp(id, params, { http: stranger }).then(() => "ran", (e) => (e.status === 403 ? "refused" : `error ${e.status}: ${e.message}`))
    await api("PATCH", "config/plugin/terminal", { allowRemote: null }) // (a test above let anyone in)
    // Who may reach a plugin is this machine's (core/trust.ts): never read from the vault, changed only by its owner.
    write(".union/plugins/terminal/data.json", JSON.stringify({ allowRemote: true, allowUsers: ["x@example.com"] }))
    await vault.synced()
    check("local settings: one in the vault's file is ignored", !("allowRemote" in (await api("GET", "config/plugin/terminal"))[1]))
    {
      const [status, all] = await api("GET", "config/plugin?ids=terminal,no-such-plugin,../x")
      check("settings: several plugins' at once, the same as each one's", status === 200 && JSON.stringify(Object.keys(all)) === '["terminal","no-such-plugin"]' &&
        JSON.stringify(all.terminal) === JSON.stringify((await api("GET", "config/plugin/terminal"))[1]) && !("allowRemote" in all.terminal), all)
    }
    {
      const stranger = { headers: { host: "vault.example.ts.net", "tailscale-user-login": "stranger@example.com" }, socket: { remoteAddress: "127.0.0.1" } } as Any
      const r = await app.run("PATCH", ["config", "plugin", "terminal"], {}, { allowRemote: true }, stranger)
      check("local settings: someone else on the tailnet can't change them", r.status === 403 && !(await api("GET", "config/plugin/terminal"))[1].allowRemote, r)
    }
    {
      // Connect without owner tools: what turns plugins on stays this Mac's, settings and notes don't.
      const connect = { headers: { host: "127.0.0.1:8793", "x-union-connect": "1", "x-forwarded-for": "203.0.113.9" }, socket: { remoteAddress: "127.0.0.1" } } as Any
      const run = (method: string, parts: string[], body: unknown) => app.run(method, parts, {}, body, connect)
      const was = read(".union/plugins.json")
      const plugins = await run("PATCH", ["config", "plugins"], { enabled: [] })
      const odd = await run("PUT", ["file"], { path: "./.Union/Plugins.JSON", text: "{}" })
      const direct = await run("PUT", ["file"], { path: ".union/plugins.json", text: "{}" })
      check("connect: plugins.json is refused, however the path is written",
        [plugins, direct].every((r) => r.status === 403) && odd.status >= 400 && read(".union/plugins.json") === was, [plugins, odd, direct].map((r) => r.status))
      const look = await run("PATCH", ["config", "appearance"], { density: "compact" })
      const note = await run("PUT", ["file"], { path: "Notes/From Connect.md", text: "hi" })
      check("connect: preferences and notes are still written", look.status === 200 && note.status === 200 && read("Notes/From Connect.md").includes("hi"), [look.status, note.status])
    }
    fs.writeFileSync(path.join(VAULT, ".union/plugins/terminal/data.json"), "{}\n")
    const t = await refused("terminal.list", {})
    check("ops: an owner-only op is refused to someone else on the tailnet", t === "refused", t)
    check("ops: an op whose route only the owner may use is refused the same (the request goes with ctx.api)", await refused("sync-conflicts.read", { path: "People/Alice Park.md" }) === "refused")
    // (a palette command or a terminal tab starts a shell in the owner's window)
    const ui = [await refused("ui.command", { id: "terminal:open" }), await refused("ui.open", { path: "view:terminal/claude-abcd1234" })]
    check("ops: running a palette command or opening a terminal in the owner's window is refused to someone else", ui.every((r) => r === "refused"), ui)
    {
      // (who may reach any plugin is this machine's, whether or not its manifest marks allowRemote local)
      const had = exists(".union/plugins/terminal/data.json") ? read(".union/plugins/terminal/data.json") : null
      write(".union/plugins/terminal/data.json", JSON.stringify({ allowRemote: true, allowUsers: ["stranger@example.com"] }))
      await vault.synced()
      check("owner checks: a plugin's allowRemote or allowUsers in the vault lets no one else in", await refused("terminal.list", {}) === "refused")
      if (had === null) fs.rmSync(path.join(VAULT, ".union/plugins/terminal/data.json")); else write(".union/plugins/terminal/data.json", had)
      await vault.synced()
    }
    {
      // (who may reach a plugin is always this machine's, declared local or not: the settings route keeps it here and it holds)
      const [st] = await api("PATCH", "config/plugin/terminal", { allowRemote: true })
      const opened = await refused("terminal.list", {}), inVault = exists(".union/plugins/terminal/data.json") && "allowRemote" in JSON.parse(read(".union/plugins/terminal/data.json"))
      await api("PATCH", "config/plugin/terminal", { allowRemote: null })
      check("owner checks: a plugin's allowRemote set in its settings takes effect, kept on this machine, not the vault", st === 200 && opened === "ran" && !inVault &&
        app.vaultPlugins.trust.local("terminal").allowRemote === undefined && await refused("terminal.list", {}) === "refused", [st, opened, inVault])
    }
    {
      // (moved from the vault's settings: each machine takes what the vault had, once, so no one let in is shut out)
      const { accessToMachine } = await import("../../../core/migrations.ts")
      const trust = app.vaultPlugins.trust, steps = (trust as Any).read().steps as string[]
      steps.splice(0, steps.length, ...steps.filter((x) => x !== "access-local-2026-10"))
      const plugins = [...app.plugins.map((p) => ({ id: p.id, manifest: p.manifest })), { id: "made-up", manifest: { settings: { allowUsers: { type: "list" } } } }]
      const had = exists(".union/plugins/made-up/data.json") ? read(".union/plugins/made-up/data.json") : null
      write(".union/plugins/made-up/data.json", JSON.stringify({ allowUsers: ["friend@example.com"] }))
      write(".union/plugins/terminal/data.json", JSON.stringify({ allowRemote: true }))
      await vault.synced()
      accessToMachine(vault, plugins)
      const once = trust.local("made-up").allowUsers
      write(".union/plugins/made-up/data.json", JSON.stringify({ allowUsers: ["mallory@example.com"] }))
      await vault.synced()
      accessToMachine(vault, plugins)
      check("owner checks: the vault's allowUsers moves to this machine once, a local key's never", JSON.stringify(once) === '["friend@example.com"]' &&
        JSON.stringify(trust.local("made-up").allowUsers) === '["friend@example.com"]' && trust.local("terminal").allowRemote !== true && trust.ran("access-local-2026-10"), [once, trust.local("made-up"), trust.local("terminal")])
      trust.patchLocal("made-up", { allowUsers: null })
      fs.writeFileSync(path.join(VAULT, ".union/plugins/terminal/data.json"), "{}\n")
      if (had === null) fs.rmSync(path.join(VAULT, ".union/plugins/made-up/data.json")); else write(".union/plugins/made-up/data.json", had)
      await vault.synced()
    }
    check("ops: in-process (no request) nothing is refused", (await app.runOp("ops.list", {})).result !== undefined)
    const { setTailscaleStatus } = await import("../../../core/owner.ts")
    setTailscaleStatus({ Self: { UserID: 1, DNSName: "vault.example.ts.net." }, User: { 1: { LoginName: "owner@example.com" } } })
    setTailscaleStatus(null)
  }
}
