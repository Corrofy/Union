// What a server runs and whether a commit is live (core/running.ts, core/webbuild.ts, app.version's verdict): on a
// throwaway git repo and build folder. In npm test.
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { check, exit, section, sleep, summary, tempDir, waitFor } from "./test/lib.ts"
import { stampIn, stampOf, stampText } from "../core/buildstamp.ts"
import { gitEnv } from "../core/gitenv.ts"
import { isHash, runningIn } from "../core/running.ts"
import { versionOps } from "../core/coreops/version.ts"
import { Version } from "../core/contracts/version.ts"
import { webBuilds } from "../core/webbuild.ts"
import { giveGraph } from "../core/update/graph.ts"
const t0 = Date.now()

const tmp = tempDir("union-running-test-")
const repo = path.join(tmp, "repo"), dist = path.join(repo, "web", "dist")
const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=Alice Park", "-c", "user.email=alice@example.com", ...args], { cwd: repo, encoding: "utf8", stdio: "pipe", env: gitEnv() }).trim()
fs.mkdirSync(repo, { recursive: true })
git("init", "--quiet", "-b", "main")
const commit = (files: Record<string, string>, msg: string) => {
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), text) }
  git("add", "-A"); git("commit", "--quiet", "-m", msg)
  return git("rev-parse", "HEAD")
}
/** A build of `sha` in web/dist, as vite.config.ts writes one: its entry and stamp. */
const build = (entry: string, sha: string | null, subject = "a subject") => {
  fs.mkdirSync(dist, { recursive: true })
  const meta = sha ? `<meta name="union-build" content="${stampText({ commit: sha, at: 1_700_000_000_000, subject }).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">` : ""
  fs.writeFileSync(path.join(dist, "index.html"), `<!doctype html><html><head>${meta}<script type="module" crossorigin src="./assets/${entry}"></script><link rel="stylesheet" href="./assets/index-1.css"></head></html>`)
}

section("the stamp")
const s = { commit: "a".repeat(40), at: 1_700_000_000_000, subject: 'fix(web): "quotes" & <tags>' }
check("its text reads back", JSON.stringify(stampOf(stampText(s))) === JSON.stringify(s), stampOf(stampText(s)))
check("as an index.html says it (escaped)", stampIn(`<meta name="union-build" content="${stampText(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}">`)?.subject === s.subject)
check("none, or not one: null", stampIn("<html></html>") === null && stampOf("main 12 x") === null)

await section("the build served", async () => {
  build("index-A.js", null)
  const b = webBuilds(dist, 50)
  check("its entry, the files it starts with", b.read().entry === "index-A.js" && b.read().eager.length === 2 && b.read().stamp === null, b.read())
  const heard: string[] = []
  const off = b.on((x) => heard.push(x.entry!))
  await sleep(150)
  check("listening tells nothing until it changes", heard.length === 0)
  build("index-B.js", "b".repeat(40))
  check("a new build is told once", !!(await waitFor(() => heard.length === 1, 3000, 25)) && heard[0] === "index-B.js", heard)
  check("with its stamp", b.read().stamp?.commit === "b".repeat(40))
  fs.writeFileSync(path.join(dist, "index.html"), "<!doctype html>") // (half written)
  await sleep(450)
  build("index-B.js", "b".repeat(40))
  await sleep(450)
  check("one written again, or half written, isn't news", heard.length === 1, heard)
  off()
  build("index-C.js", null)
  await sleep(450)
  check("nothing heard once nobody listens", heard.length === 1, heard)
})

await section("the commit it runs", async () => {
  const a = commit({ "server.ts": "1", "web/src/a.tsx": "1" }, "first")
  build("index-A.js", a)
  const r = runningIn(repo, webBuilds(dist).read)
  const at = await r.running()
  check("the one it started on, with its subject", at.commit === a && at.subject === "first" && at.branch === "main" && at.web.commit === a, at)
  const b = commit({ "web/src/a.tsx": "2" }, "feat(web): two")
  build("index-B.js", b, "feat(web): two")
  const web = await r.running()
  check("after a web-only update, the web build's", web.commit === b && web.subject === "feat(web): two" && web.startedOn === a, web)
  check("the commit it started on, told without working out the web build's", await r.startedOn() === a)
  const c = commit({ "core/x.ts": "3" }, "feat(server): three")
  build("index-C.js", c)
  const back = await r.running()
  check("built from one that changes the server: still the one it started on, till it restarts", back.commit === a && back.web.commit === c, back)
  check("has: itself and what came before it", await r.contains(b, a) === true && await r.contains(b, b.slice(0, 7)) === true)
  check("not what came after", await r.contains(a, b) === false)
  const late = path.join(tmp, "late"), lateGit = (...args: string[]) => execFileSync("git", ["-c", "user.name=Alice Park", "-c", "user.email=alice@example.com", ...args], { cwd: late, encoding: "utf8", stdio: "pipe", env: gitEnv() }).trim()
  fs.mkdirSync(late)
  const unsure = runningIn(late, webBuilds(path.join(late, "dist")).read)
  check("git not able to say as it started: no commit", (await unsure.running()).commit === null)
  lateGit("init", "--quiet", "-b", "main"); fs.writeFileSync(path.join(late, "a.txt"), "1"); lateGit("add", "-A"); lateGit("commit", "--quiet", "-m", "late")
  check("…nor a commit made after it started: that isn't the code it loaded", (await unsure.running()).commit === null)
  check("a short hash in full, an unknown one null", await r.resolve(b.slice(0, 7)) === b && await r.resolve(b.toUpperCase()) === b && await r.resolve("deadbeef") === null)
  check("never a name: HEAD, a branch, a relative ref, an option", await r.resolve("HEAD") === null && await r.resolve("main") === null && await r.resolve(`${c}~1`) === null && await r.resolve("--all") === null)
  git("branch", "feedfacecafe", a)
  check("a branch named like a hash isn't taken for one", await r.resolve("feedfacecafe") === null)
  check("a short hash naming one commit isn't ambiguous", await r.ambiguous(b.slice(0, 7)) === false && await r.ambiguous(b) === false)
  check("isHash: hashes only", isHash(b) && isHash(b.slice(0, 4)) && !isHash("HEAD") && !isHash("main") && !isHash("abc") && !isHash(`${b.slice(0, 7)}^`) && !isHash("v1.2.0"))
  const none = runningIn(path.join(tmp, "nowhere"), () => ({ entry: null, eager: [], stamp: null }))
  check("not a checkout: unknown", (await none.running()).commit === null && await none.contains("a".repeat(40), "b".repeat(40)) === null)
  check("… and whether a process runs older code, unknown", (await none.processes([{ id: "server", commit: a }]))[0].stale === null)
})

await section("whether each process runs older code (the module graph)", async () => {
  const sha = commit({ "server.ts": `import "./core/a.ts"`, "core/a.ts": "export const a = 1", "web/src/x.tsx": "", "README.md": "" }, "graph")
  const r = runningIn(repo, () => ({ entry: null, eager: [], stamp: null }))
  const ask = () => r.processes([{ id: "server", commit: sha }, { id: "desktop", commit: null }, { id: "termd", commit: "f".repeat(40) }])
  const without = (await ask())[0]
  check("no graph given by the host (the web demo): can't say, and why", without.stale === null && /no module graph/.test(without.why ?? ""), without)
  giveGraph(() => import("../core/update/closure.ts")) // (as server.ts does)
  fs.writeFileSync(path.join(repo, "README.md"), "more"); fs.writeFileSync(path.join(repo, "web/src/x.tsx"), "more")
  let [server, app, keeper] = await ask()
  check("what the server doesn't reach changed: not stale", server.stale === false && server.label === "Server", server)
  check("a process that didn't say its commit, or one this checkout hasn't: can't say, and why", app.stale === null && !!app.why && keeper.stale === null && /doesn't have/.test(keeper.why ?? ""), [app, keeper])
  fs.writeFileSync(path.join(repo, "core/a.ts"), "export const a = 2") // (uncommitted: what the disk has is what a restart runs)
  ;[server] = await ask()
  check("a file it reaches changed: stale, saying which and how", server.stale === true && server.first === "core/a.ts" && server.chain?.join(">") === "server.ts>core/a.ts", server)
  git("checkout", "--", ".")
})

await section("whether each part runs a commit: it, or older code its change doesn't reach", async () => {
  // (the graph given above, as server.ts does; server.ts reaches core/a.ts)
  const base = commit({ "web/index.html": `<script type="module" src="./src/x.tsx"></script>`, "web/src/x.tsx": "1", "electron/shell/boot.mjs": "" }, "base")
  const r = runningIn(repo, webBuilds(dist).read)
  const startedOnBase = await r.running()
  const web = commit({ "web/src/x.tsx": "2", "vite.config.ts": "export default {}", "CHANGELOG.md": "- two" }, "fix(web): two")
  const server = commit({ "core/a.ts": "export const a = 3" }, "fix(server): three")
  const of = async (sha: string, code: string, built: string) => Object.fromEntries((await r.runsOf(sha, [{ id: "server", commit: code }, { id: "web", commit: built },
    { id: "desktop", commit: null }])).map((p) => [p.id, p]))
  let x = await of(web, base, web)
  check("a web-only commit taken in place: the web app runs it, the server older code it doesn't change, the desktop app too", x.web.runs === "it" && x.server.runs === "untouched" && x.desktop.runs === "untouched", x)
  check("it started on the commit HEAD was then", startedOnBase.startedOn === base, startedOnBase)
  x = await of(web, base, base)
  check("… a web app built before it: older, naming the file", x.web.runs === "older" && x.web.file === "vite.config.ts", x)
  x = await of(server, base, server)
  check("a server commit the server hasn't restarted onto: older, naming the file", x.server.runs === "older" && x.server.file === "core/a.ts" && x.web.runs === "it", x)
  check("… once it has: it", (await of(server, server, server)).server.runs === "it")
  const desk = commit({ "electron/shell/boot.mjs": "// one" }, "fix(desktop): one")
  check("a desktop commit with a desktop app that didn't say its commit: can't say", (await of(desk, desk, desk)).desktop.runs === "unknown")
  build("index-W.js", web, "fix(web): two")
  check("running: built from a commit whose changes the server doesn't reach (vite.config.ts, by the graph), that commit", (await r.running()).commit === web, await r.running())
})

await section("app.version is static", async () => {
  const op = versionOps()[0]
  check("id/cli", op.id === "app.version" && op.cli === "version")
  check("no commit param", !("commit" in (op.params ?? {})) && !("wait" in (op.params ?? {})) && !("machine" in (op.params ?? {})), op.params)
  const ctx = { who: { client: "cli" } } as Parameters<typeof op.run>[1]
  const r = Version.parse(await op.run({}, ctx))
  check("has version/api/pid/started", typeof r.version === "string" && typeof r.api === "number" && typeof r.pid === "number" && typeof r.started === "number", r)
  check("has web/processes shape", !!r.web && Array.isArray(r.processes), r)
  const text = op.text!(r, {})
  check("text names version", text.includes(`Union ${r.version}`), text)
})

await exit(summary("running", t0))
