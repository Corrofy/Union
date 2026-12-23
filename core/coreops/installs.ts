import fs from "node:fs"
import type { App } from "../app.ts"
import { parseSource, place, readLock, stageSource, unlock } from "../installs.ts"
import { defineOp, type Op, OpError, type Param } from "../ops.ts"
import { disclosed, disclosuresOf } from "../pluginmeta.ts"
import { settingsFile } from "../rules.ts"
import { DIR } from "../vaultplugins.ts"
import { strings } from "../values.ts"

const SOURCE = { type: "string", required: true, description: "a folder on this machine containing a plugin" } satisfies Param

/** Install a plugin from a local folder. */
export async function installFrom(app: App, source: string) {
  const src = parseSource(source)
  const f = stageSource(src, new Map(app.app.map((p) => [p.id, p.tier])), new Map([...app.vaultPlugins.found].map(([x, vp]) => [x, vp.dir])))
  try {
    const version = f.manifest.version ?? ""
    const lock = readLock(app.vault)
    if (fs.existsSync(app.vault.abs(`${DIR}/${f.id}/manifest.json`))) {
      throw new OpError(lock[f.id] ? `${f.id} is installed already (${lock[f.id].version})`
        : `there's a vault plugin '${f.id}' already, made here: rename or remove it first`, 409)
    }
    const entry = await app.hold(() => place(app.vault, f, src))
    app.vaultPlugins.trust.noEdits(f.id)
    await app.syncPlugins()
    return { id: f.id, name: f.manifest.name ?? f.id, version, folder: `${DIR}/${f.id}`, disclosures: disclosuresOf(f.manifest), source: entry }
  } finally {
    f.done()
  }
}

export function installOps(app: App): Op[] {
  return [defineOp({
    id: "plugin.install",
    cli: "plugin install",
    summary: "Install a plugin from a local folder (off until turned on).",
    help: `Copies a plugin from a local folder into .union/plugins/<id>/ (off, and waiting for this machine's owner to
allow it). Its record in .union/plugins-lock.json syncs with the vault. A local folder stays its owner's work:
allowed once, its later edits run without asking.

  vau plugin install ~/code/lighthouse`,
    kind: "write",
    owner: "installing a plugin",
    params: {
      source: SOURCE,
    },
    args: ["source"],
    run: ({ source }) => installFrom(app, String(source)),
    text: (r) => `Installed ${r.name} ${r.version} in ${r.folder} (off). It waits for this machine's owner to allow it: vau plugin allow ${r.id}` +
      (r.disclosures.shell || r.disclosures.outsideVault || r.disclosures.clipboard || r.disclosures.network?.length ? `\nSays it ${disclosed(r.disclosures).join("; ")}.` : ""),
  }), defineOp({
    id: "plugin.uninstall",
    cli: "plugin uninstall",
    summary: "Remove a vault plugin: turned off, its folder to the trash, its lock entry and this machine's approval gone.",
    help: `Turns a vault plugin off, moves .union/plugins/<id>/ to the vault's .trash, and forgets where it came from
(.union/plugins-lock.json) and that this machine allowed it. One installed from elsewhere keeps its settings
(data.json and its other settings files), for when it's installed again; one made here goes whole.

  vau plugin uninstall lighthouse`,
    kind: "destructive",
    owner: "removing a plugin",
    params: { id: { type: "string", required: true, description: "the vault plugin's id" } },
    args: ["id"],
    run: async ({ id }) => {
      const rel = `${DIR}/${id}`
      if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !fs.existsSync(app.vault.abs(rel)) || !app.vaultPlugins.found.has(id)) throw new OpError(`there's no vault plugin '${id}'`, 404)
      const enabled = strings(app.vault.config("plugins").enabled)
      if (enabled.includes(String(id))) app.vault.patchConfig("plugins", { enabled: enabled.filter((x) => x !== id) })
      const installed = !!readLock(app.vault)[String(id)]
      const kept = installed ? fs.readdirSync(app.vault.abs(rel)).filter(settingsFile).map((file) => [file, fs.readFileSync(app.vault.abs(`${rel}/${file}`))] as const) : []
      const to = app.vault.toTrash(rel)
      if (kept.length) fs.mkdirSync(app.vault.abs(rel), { recursive: true })
      for (const [file, data] of kept) fs.writeFileSync(app.vault.abs(`${rel}/${file}`), data)
      unlock(app.vault, String(id))
      app.vaultPlugins.trust.forget(String(id))
      await app.syncPlugins()
      return { id: String(id), trashed: to, kept: kept.length ? `${rel}/` : null }
    },
    text: (r) => `Removed ${r.id}: its folder is in ${r.trashed}.${r.kept ? ` Its settings stay in ${r.kept}.` : ""}`,
  })]
}
