import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { OpError } from "./ops.ts"
import { today } from "./plugins.ts"
import { DISCLOSURES, disclosuresOf } from "./pluginmeta.ts"
import { ignoreOf, settingsFile, userFilesOf, walk } from "./rules.ts"
import type { Manifest } from "./contracts/manifest.ts"
import { checkVaultPlugin, DIR, digestOf } from "./vaultplugins.ts"
import { removeTree, type Item, type Vault } from "./vault.ts"
import { isObj, messageOf } from "./values.ts"

export type Locked = { source: string; version: string; hash: string; installed: string; repo?: string }
const LOCK = "plugins-lock"

export type Source = { given: string; folder: string }
type Staged = { dir: string; id: string; manifest: Manifest; done: () => void }

export function parseSource(given: string): Source {
  const s = given.trim()
  if (s.startsWith("-")) throw new OpError(`'${given}' isn't a plugin's source: it starts with a dash`)
  const local = /^(\/|~[\\/]|\.\.?[\\/]|\.\.?$|[a-z]:[\\/]|\\\\)/i.test(s) || fs.existsSync(path.resolve(s.replace(/^~(?=[\\/])/, os.homedir())))
  if (!local) throw new OpError(`'${given}' isn't a local plugin folder. Remote plugin sources are not supported.`, 422)
  const folder = path.resolve(s.replace(/^~(?=[\\/])/, os.homedir()))
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new OpError(`there's no folder ${folder}`, 404)
  return { given, folder }
}

/** Copy a local plugin folder to a temporary folder so it can be checked and placed as one unit. */
export function stageSource(src: Source, tiers: Map<string, string>, vault: Map<string, string>): Staged {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "union-install-"))
  const done = () => removeTree(tmp)
  try {
    const from = src.folder
    let raw: unknown
    try { raw = JSON.parse(fs.readFileSync(path.join(from, "manifest.json"), "utf8")) } catch (e) {
      throw new OpError(`${src.given} has no readable manifest.json at its top (${messageOf(e)})`, 422)
    }
    if (!isObj<Item>(raw)) throw new OpError(`${src.given}'s manifest.json isn't an object`, 422)
    const manifest = raw
    const id = typeof manifest.id === "string" ? manifest.id : ""
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new OpError(`${src.given}: its manifest's id must be lowercase letters, digits and dashes`, 422)
    if (tiers.has(id)) throw new OpError(`${src.given} is '${id}', which is one of the app's own plugins: it can't be installed`, 409)
    const dir = path.join(tmp, "stage", id)
    stage(from, dir)
    const ids = new Map([...[...vault.keys()].map((v): [string, string] => [v, "vault"]), [id, "vault"], ...tiers])
    const label = `${DIR}/${id}`
    const checked = checkVaultPlugin(dir, { ids, label, manifest, dirOf: (r) => vault.get(r) ?? path.join(path.dirname(dir), r) })
    if (checked.problems.length || !checked.manifest) throw new OpError(`${src.given} can't be installed`, 422, checked.problems)
    return { dir, id, manifest: checked.manifest, done }
  } catch (e) {
    try { done() } catch { /* (what failed is e, not its cleanup) */ }
    throw e
  }
}

export function stage(from: string, dir: string) {
  const ignored = ignoreOf(from)
  for (const f of walk(from)) {
    if (fs.lstatSync(f).isSymbolicLink() || ignored(path.relative(from, f))) continue
    const to = path.join(dir, path.relative(from, f))
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.copyFileSync(f, to)
  }
}

export function readLock(vault: Vault): Record<string, Locked> {
  const out: Record<string, Locked> = {}
  for (const [id, value] of Object.entries(vault.config(LOCK))) {
    if (!isObj(value)) continue
    const { source, version, hash, installed, repo } = value
    if (typeof source !== "string" || typeof version !== "string" || typeof hash !== "string" || typeof installed !== "string") continue
    const entry: Locked = { source, version, hash, installed }
    if (typeof repo === "string") entry.repo = repo
    out[id] = entry
  }
  return out
}

export function asLocked(dir: string, l: Locked, now?: string) {
  try { return (now ?? digestOf(dir).content) === l.hash || digestOf(dir, true).content === l.hash } catch { return false }
}

function writeLock(vault: Vault, id: string, entry: Locked | null) {
  let cur: Item = {}
  try { cur = vault.readConfig(LOCK) ?? {} } catch { throw new OpError(".union/plugins-lock.json doesn't read: not overwriting it (fix it, or try again)", 409) }
  const next = { ...cur }
  if (entry) next[id] = entry; else delete next[id]
  if (!Object.keys(next).length) vault.removeConfig(LOCK)
  else vault.setConfig(LOCK, Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b))))
}

export function place(vault: Vault, f: Staged, src: Source): Locked {
  const root = vault.abs(DIR), target = path.join(root, f.id)
  const fresh = path.join(root, `.${f.id}.new`), old = path.join(root, `.${f.id}.old`)
  fs.rmSync(fresh, { recursive: true, force: true })
  fs.rmSync(old, { recursive: true, force: true })
  fs.mkdirSync(root, { recursive: true })
  fs.cpSync(f.dir, fresh, { recursive: true })
  const settings = fs.existsSync(target) ? fs.readdirSync(target).filter((f) => settingsFile(f) && !fs.existsSync(path.join(fresh, f))) : []
  for (const f of [...settings, ...userFilesOf(fresh)]) {
    if (!fs.existsSync(path.join(target, f))) continue
    fs.mkdirSync(path.dirname(path.join(fresh, f)), { recursive: true })
    fs.copyFileSync(path.join(target, f), path.join(fresh, f))
  }
  if (fs.existsSync(target)) fs.renameSync(target, old)
  fs.renameSync(fresh, target)
  fs.rmSync(old, { recursive: true, force: true })
  const repo = f.manifest.repo
  const entry: Locked = { source: src.given, version: f.manifest.version ?? "", hash: digestOf(target).content, installed: today(),
    ...(typeof repo === "string" && repo ? { repo } : {}) }
  writeLock(vault, f.id, entry)
  return entry
}

export function unlock(vault: Vault, id: string) {
  if (readLock(vault)[id]) writeLock(vault, id, null)
}

export function diff(installed: string, next: string, was: Item, now: Item) {
  const a = digestOf(installed).files, b = digestOf(next).files
  const files = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((f) => a[f] !== b[f]).sort()
    .map((f) => `${f in a ? (f in b ? "changed" : "removed") : "added"} ${f}`)
  const d0 = disclosuresOf(was), d1 = disclosuresOf(now)
  const disclosures: string[] = []
  const hosts0 = d0.network ?? [], hosts1 = d1.network ?? []
  const host = (h: string) => (h === "*" ? "any host you set in its settings" : h)
  for (const h of hosts1) if (!hosts0.includes(h)) disclosures.push(`now talks to ${host(h)}`)
  for (const h of hosts0) if (!hosts1.includes(h)) disclosures.push(`no longer talks to ${host(h)}`)
  for (const k of ["shell", "outsideVault", "clipboard"] as const) if (!!d0[k] !== !!d1[k]) disclosures.push(`${d1[k] ? "now" : "no longer"} ${DISCLOSURES[k]}`)
  return { files, disclosures }
}
