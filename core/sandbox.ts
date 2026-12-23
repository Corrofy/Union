import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

/** The day examples/vault is written as of. */
export const ANCHOR = "2026-10-02"
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const SAMPLE = path.join(ROOT, "examples", "vault")
export const MARKER = path.join(".union", "sandbox.json")

const DATE = /\b(\d{4})-(\d{2})-(\d{2})\b/g

export function localToday(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const utc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export const addDays = (s: string, n: number) => iso(utc(s) + n * 86400000)
export const daysFrom = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86400000)

/** A view's `month: YYYY-MM` moves as its middle day does. */
export function shiftDates(text: string, days: number) {
  if (!days) return text
  return text.replace(DATE, (m, y, mo, d) => {
    const t = Date.UTC(+y, +mo - 1, +d)
    return iso(t) === m ? iso(t + days * 86400000) : m
  }).replace(/^(\s*month:\s*)(\d{4}-\d\d)\s*$/gm, (_m, k, ym) => k + addDays(`${ym}-15`, days).slice(0, 7))
}

export function isSandbox(dir: string) {
  if (!fs.existsSync(dir)) return true
  if (!fs.statSync(dir).isDirectory()) return false
  return fs.readdirSync(dir).length === 0 || fs.existsSync(path.join(dir, MARKER))
}

export const newSandbox = (dir: string) => fs.existsSync(path.join(dir, MARKER)) && !fs.existsSync(path.join(dir, ".union", "migrations.json"))

const MAKE = 5

/** The example vault's fingerprint: a change to the sample makes old sandboxes stale. */
export function sampleStamp(source = SAMPLE) {
  const h = crypto.createHash("sha1").update(`make ${MAKE}\0`)
  for (const rel of (fs.readdirSync(source, { recursive: true }) as string[]).sort()) {
    const p = path.join(source, rel)
    if (!fs.statSync(p).isFile() || path.basename(rel) === ".DS_Store") continue
    h.update(rel.split(path.sep).join("/") + "\0").update(fs.readFileSync(p)).update("\0")
  }
  return h.digest("hex").slice(0, 12)
}

export function isStale(dir: string, today = localToday(), source = SAMPLE) {
  let m: { made?: string; sample?: string }
  try { m = JSON.parse(fs.readFileSync(path.join(dir, MARKER), "utf8")) } catch { return false }
  return m.made !== today || m.sample !== sampleStamp(source)
}

/** Copy the one note in examples/vault: a throwaway vault holds nothing else. */
export function makeSandbox(dir: string, today = localToday(), source = SAMPLE): { files: number; today: string } {
  if (!/^\d{4}-\d\d-\d\d$/.test(today)) throw new Error(`today should be YYYY-MM-DD, not ${today}`)
  const root = path.resolve(dir)
  if (root === path.parse(root).root || root === path.resolve(source)) throw new Error(`won't make a sandbox in ${root}`)
  if (!isSandbox(root)) throw new Error(`${root} isn't empty and isn't a sandbox: pick another folder`)
  fs.rmSync(root, { recursive: true, force: true })
  fs.mkdirSync(root, { recursive: true })
  let files = 0
  for (const rel of (fs.readdirSync(source, { recursive: true }) as string[]).sort()) {
    const from = path.join(source, rel)
    if (!fs.statSync(from).isFile() || path.basename(rel) === ".DS_Store") continue
    const to = path.join(root, rel)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.copyFileSync(from, to)
    if (!rel.startsWith(".")) {
      const t = new Date(Math.min(Date.now(), new Date(`${today}T12:00`).getTime()))
      fs.utimesSync(to, t, t)
    }
    files++
  }
  fs.mkdirSync(path.join(root, ".union"), { recursive: true })
  fs.writeFileSync(path.join(root, MARKER), JSON.stringify({ made: today, anchor: ANCHOR, sample: sampleStamp(source) }, null, 2) + "\n")
  files++
  return { files, today }
}
