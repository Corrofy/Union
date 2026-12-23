// The shell (electron/shell/): the app's identity and build facts (identity.ts, stamp.ts, sign.cjs on Linux), its fingerprint,
// the code root it picks and its record of each, the vau trampoline and the app's command line (argv.ts). In npm test.
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { type Any, check, exit, summary, tempDir } from "./test/lib.ts"
import { codeAt, shellAt, stamps } from "../electron/identity.ts"
import { relaunchOptions, vaultArg } from "../electron/argv.ts"
import { plainArgs } from "../electron/argv.ts"
import { parseLaunch, usage } from "../electron/cli.ts"
import { FLAGS } from "../electron/shell/cli-flags.mjs"
import { HELP, shellArgs } from "../electron/shell/args.mjs"
const t0 = Date.now()

const ROOT = path.dirname(import.meta.dirname)
const tmp = tempDir("union-shell-test-")
const put = (root: string, name: string, text: string) => {
  fs.mkdirSync(path.join(root, "electron"), { recursive: true })
  fs.writeFileSync(path.join(root, "electron", name), text)
}
const C = "c".repeat(40), REPO = "https://github.com/Alice/lighthouse.git"

// ---------- reading ----------
const none = path.join(tmp, "none")
check("no stamps (a checkout run as it is): an empty shell, no code", JSON.stringify(shellAt(none)) === "{}" && codeAt(none) === null)
const broken = path.join(tmp, "broken")
put(broken, "shell.json", "{not json")
put(broken, "build.json", "[1]")
check("broken stamps read as none", JSON.stringify(shellAt(broken)) === "{}" && codeAt(broken) === null)
const half = path.join(tmp, "half")
put(half, "build.json", JSON.stringify({ commit: C }))
check("a code stamp without its repo is none", codeAt(half) === null)
const full = path.join(tmp, "full")
put(full, "build.json", JSON.stringify({ commit: C, repo: REPO, channel: "main" }))
put(full, "shell.json", JSON.stringify({ channel: "dev", branch: "fix-tabs", commit: C, appId: "app.lighthouse.dev", productName: "Lighthouse Dev" }))
check("the code: its commit and repo only", JSON.stringify(codeAt(full)) === JSON.stringify({ commit: C, repo: REPO }), codeAt(full))
check("the shell: its channel, branch, name and id", shellAt(full).channel === "dev" && shellAt(full).branch === "fix-tabs" && shellAt(full).productName === "Lighthouse Dev"
  && shellAt(full).appId === "app.lighthouse.dev", shellAt(full))

// ---------- writing (stamp.ts) ----------
const P = "e".repeat(64)
const stamp = (env: Record<string, string>) => stamps({ commit: C, repo: REPO, branch: "fix-tabs", fingerprint: P, env })
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
check("a release: release, no channel", same(stamp({ UNION_RELEASE: "1" }).shell, { release: true, commit: C, fingerprint: P }), stamp({ UNION_RELEASE: "1" }))
check("a nightly: a release on its channel", same(stamp({ UNION_RELEASE: "1", UNION_CHANNEL: "nightly" }).shell, { release: true, channel: "nightly", commit: C, fingerprint: P }))
check("Main: its channel", same(stamp({ UNION_CHANNEL: "main" }).shell, { channel: "main", commit: C, fingerprint: P }))
check("Dev: its channel and branch", same(stamp({ UNION_CHANNEL: "dev" }).shell, { channel: "dev", branch: "fix-tabs", commit: C, fingerprint: P }))
check("an unknown channel: none", same(stamp({ UNION_CHANNEL: "beta" }).shell, { commit: C, fingerprint: P }))
check("the code's stamp is the same on every channel", ["main", "dev", "nightly"].every((c) => same(stamp({ UNION_CHANNEL: c }).code, { commit: C, repo: REPO })))
// (update.sh's stage, an old app's too, greps build.json's commit on a line of its own)
const line = /^.*"commit": *"([0-9a-f]*)".*$/m.exec(JSON.stringify(stamp({}).code, null, 2))?.[1]
check("build.json as stamp.ts writes it gives update.sh its commit", line === C, line)

// ---------- packaging (sign.cjs: Linux only) ----------
const { stampShell } = createRequire(import.meta.url)(path.join(ROOT, "electron", "sign.cjs"))
{
  const res = "resources/app", out = path.join(tmp, "out-linux")
  put(path.join(out, res), "shell.json", JSON.stringify({ channel: "main", commit: C }))
  stampShell({ appOutDir: out, packager: { appInfo: { id: "app.lighthouse.main", productName: "Lighthouse Main" } } })
  check("the packaged Linux shell gains the name and id it was packaged as",
    same(shellAt(path.join(out, res)), { channel: "main", commit: C, appId: "app.lighthouse.main", productName: "Lighthouse Main" }), shellAt(path.join(out, res)))
}

// ---------- one reader ----------
const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith(".ts") ? [path.join(dir, e.name)] : [])
const readers = files(path.join(ROOT, "electron")).filter((f) => !/[/\\](identity|stamp|dev)\.ts$/.test(f))
  .filter((f) => /"(build|shell)\.json"/.test(fs.readFileSync(f, "utf8")))
check("in the app, only identity.ts reads its stamps", !readers.length, readers.map((f) => path.relative(ROOT, f)))
// (a root's package.json says "Union" from a checkout: Dev and Main would open the release's userData)
check("its name and id never come from package.json", !fs.readFileSync(path.join(ROOT, "electron", "main.ts"), "utf8").includes("package.json"))

// ---------- the fingerprint (electron/shell/print.mjs, inputs.json) ----------
const { fingerprint } = await import("../electron/shell/print.mjs")
const inputs = JSON.parse(fs.readFileSync(path.join(ROOT, "electron/shell/inputs.json"), "utf8")) as { files: string[]; package: string[]; electron: string }
/** A copy of what the fingerprint reads, and a file it doesn't. */
function shellCopy(name: string) {
  const at = path.join(tmp, name)
  for (const f of [...inputs.files, "package.json", inputs.electron, "core/appentry.ts"]) fs.cpSync(path.join(ROOT, f), path.join(at, f), { recursive: true })
  return at
}
const base = shellCopy("print-base"), p0 = fingerprint(base)
check("the fingerprint: the same twice, and the checkout's own", p0 === fingerprint(base) && p0 === fingerprint(ROOT) && /^[0-9a-f]{64}$/.test(p0))
const moved = (what: string, change: (at: string) => void) => { const at = shellCopy(`print-${what.replace(/\W+/g, "-")}`); change(at); return fingerprint(at) !== p0 }
const edit = (f: string, fn: (s: string) => string) => (at: string) => fs.writeFileSync(path.join(at, f), fn(fs.readFileSync(path.join(at, f), "utf8")))
const pkg = (fn: (p: Record<string, Any>) => void) => edit("package.json", (s) => { const p = JSON.parse(s); fn(p); return JSON.stringify(p, null, 2) })
check("...moves with the bootstrap", moved("boot", edit("electron/shell/boot.mjs", (s) => s + "\n// x\n")))
check("...with a new shell file", moved("new file", (at) => fs.writeFileSync(path.join(at, "electron/shell/new.mjs"), "")))
check("...with the app's id, its main and Electron's version", moved("appid", pkg((p) => { p.build.appId = "app.lighthouse.x" })) && moved("main", pkg((p) => { p.main = "x.mjs" }))
  && moved("electron", edit(inputs.electron, (s) => { const l = JSON.parse(s); l.packages["node_modules/electron"].version = "1.0.0"; return JSON.stringify(l) })))
check("...not with the code or package.json's scripts or files", !moved("code", edit("core/appentry.ts", (s) => s + "\n"))
  && !moved("scripts", pkg((p) => { p.scripts.x = "y"; p.build.files = [...p.build.files, "x/**"] })))
const shellFiles = fs.readdirSync(path.join(ROOT, "electron/shell")).filter((f) => f.endsWith(".mjs"))
const imports = shellFiles.flatMap((f) => [...fs.readFileSync(path.join(ROOT, "electron/shell", f), "utf8").matchAll(/^\s*(?:import|export)\b[^"']*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/gm)]
  .map((m) => ({ f, spec: m[1] ?? m[2] })))
const unlisted = imports.filter(({ spec }) => !(spec.startsWith("node:") || spec === "electron" || (spec.startsWith("./") && !spec.slice(2).includes("/"))))
check("the shell imports only Node's, Electron's and its own files, all fingerprinted", imports.length > 5 && !unlisted.length && inputs.files.includes("electron/shell"), unlisted)

// The shell no longer selects code-store/update roots at runtime; it runs the bundle's code.
// Update-root picker/record tests were removed with that runtime behavior.

// ---------- Union Dev's instances (electron/devinstance.ts) ----------
{
  const D = await import("../electron/devinstance.ts")
  const data = path.join(tmp, "devdata"), wa = path.join(tmp, "wt", "lighthouse"), wb = path.join(tmp, "wt2", "lighthouse")
  fs.mkdirSync(wa, { recursive: true }); fs.mkdirSync(wb, { recursive: true })
  check("two worktrees of one name get their own instances", D.slugOf(wa) !== D.slugOf(wb) && D.slugOf(wa).startsWith("lighthouse-") && D.slugOf(wa) === D.slugOf(wa + "/"))
  check("...and an instance its own data, under Dev's", D.appData(data, wa) === path.join(data, "instances", D.slugOf(wa), "app") && D.appData(data, wa) !== D.appData(data, wb))
  check("a shell is kept by its fingerprint", D.shellDir(data, P) === path.join(data, "shells", P.slice(0, 16)))
  const ud = D.appData(data, wa), hd = path.join(D.instancesOf(data, wa), "headless-12")
  for (const d of [ud, hd]) fs.mkdirSync(d, { recursive: true })
  fs.writeFileSync(path.join(ud, "instance.json"), JSON.stringify({ pid: 12, root: wa, worktree: "lighthouse", headless: false, debugPort: null, started: 1 }))
  const all = D.instances(data), mine = D.instances(data, wa)
  check("instances: each worktree's, kept and headless, with their records", all.length === 2 && mine.length === 2 && mine.find((i) => !i.headless)?.info?.pid === 12
    && mine.find((i) => i.headless)?.info === null && !D.instances(data, wb).length, all)
  const ps = [`  41 /Apps/Lighthouse Dev.app/Contents/MacOS/Lighthouse Dev HOME=/Users/alice UNION_USER_DATA=${ud} UNION_CODE_ROOT=${wa}`,
    `  42 /Apps/Lighthouse Dev Helper termd.ts /tmp/s.sock UNION_USER_DATA=${ud}`, `  43 node other.ts UNION_USER_DATA=${ud}-2 X=1`,
    `  44 node elsewhere.ts UNION_USER_DATA=${hd}`, "  45 /bin/zsh -l"].join("\n")
  check("what an instance started is told by its userData, not one that begins the same", same(D.ownedBy(ps, ud), [41, 42]) && same(D.ownedBy(ps, hd), [44]), D.ownedBy(ps, ud))
}

// ---------- which processes a change reaches (electron/devreach.ts: the module graph) ----------
{
  const { reach } = await import("../electron/devreach.ts")
  const cache = new Map(), r = (...f: string[]) => { const x = reach(ROOT, f, cache); return [x.web, x.server, x.main].map(Number).join("") }
  check("a Dev instance: a page's source rebuilds the web app, a backend file restarts the servers, a main-process file relaunches",
    r("web/src/App.tsx")[0] === "1" && r("core/coreops/version.ts")[1] === "1" && r("electron/menu.ts")[2] === "1", [r("web/src/App.tsx"), r("core/coreops/version.ts"), r("electron/menu.ts")])
  check("...one both import, both", r("core/appentry.ts").endsWith("11"))
}

// ---------- the command line (electron/argv.ts) ----------
{
  const exe = "/opt/lighthouse/electron", app = "/src/lighthouse/", v = path.resolve("/vaults/alice")
  check("--vault <path> and --vault=<path> name the vault, from where it was asked", vaultArg([exe, app, "--vault", "/vaults/alice"]) === v &&
    vaultArg([exe, "--vault=/vaults/alice", app]) === v && vaultArg([exe, app, "--vault", "alice"], "/vaults") === v && vaultArg([exe, app]) === null && vaultArg([exe, "--vault="]) === null)
  // (Chromium's command line, a relaunch's, puts switches first: `--vault` alone would take the app's folder for its path)
  const { args } = relaunchOptions([exe, app, "--vault", "/vaults/alice", "--no-sandbox"])
  check("a relaunch keeps the command line, its vault joined to --vault=", JSON.stringify(args) === JSON.stringify([app, `--vault=${v}`, "--no-sandbox"]) &&
    vaultArg([exe, ...args.filter((a) => a.startsWith("-")), ...args.filter((a) => !a.startsWith("-"))]) === v, args)
}

// ---------- the desktop app's own flags (electron/cli.ts, shell/args.mjs) ----------
{
  const exe = "/opt/lighthouse/electron", app = "/src/lighthouse/"
  const l = parseLaunch([exe, app, "--vault", "vault", "--new", "Notes/Ada", "--daily", "--search", "lighthouse", "--no-restore", "--config", "cfg", "-v", "one.md", "two.md"], false, "/home/alice")
  check("the launch flags: paths, a vault, note, day, search and no restore or verbose", same(l, { paths: ["/home/alice/one.md", "/home/alice/two.md"], vault: "/home/alice/vault", newName: "Notes/Ada", daily: true,
    search: "lighthouse", noRestore: true, config: "/home/alice/cfg", verbose: true, help: false, version: false, error: null }), l)
  const short = parseLaunch([exe, "--help", "-V"], true)
  check("-h/-V and --help/--version are answered, and a missing value is an error", short.help && short.version
    && parseLaunch([exe, "--search"], true).error === "--search needs a value" && parseLaunch([exe, "--vault=x"], true).vault === path.resolve("x"), short)
  const early = shellArgs([exe, app, "--config", "cfg", "--new", "Ada", "--help", "--verbose"], "/home/alice")
  check("the shell sees config and the flags it must answer before a window", early.config === "/home/alice/cfg" && early.help && early.verbose
    && shellArgs([exe, app, "--config"], "/home/alice").error === "--config needs a value" && usage() === HELP, early)
  const packed = shellArgs([exe, "--config", "cfg", "--version"], "/home/alice", true)
  check("a packaged app's argv has no app path to skip", packed.config === "/home/alice/cfg" && packed.version && !packed.error
    && shellArgs([exe, "--help"], "/home/alice", true).help, packed)
  const after = parseLaunch([exe, "--", "--odd.md", "--config", "not-a-flag"], true, "/home/alice")
  check("-- ends the flags so a path may begin with a dash", same(after.paths, ["/home/alice/--odd.md", "/home/alice/--config", "/home/alice/not-a-flag"]) && after.config === null
    && same(plainArgs([exe, "--", "--odd.md", "--config", "not-a-flag"], true), ["--odd.md", "--config", "not-a-flag"]), after)
  check("the guide's flag table is drawn from the same definitions", FLAGS.every((f) => HELP.includes(f.name)) && HELP.includes("--vault <dir>"), HELP)
}

await exit(summary("shell", t0))
