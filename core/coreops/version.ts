// app.version: what this server runs: Union's version, the plugin API's, its commit and branch.
import { defineOp, type Op } from "../ops.ts"
import type { Process, Version } from "../contracts/version.ts"
import { processes, running } from "../running.ts"
import { API_VERSION, APP_VERSION } from "../version.ts"

const short = (sha: unknown) => String(sha).slice(0, 7)

export function versionOps(): Op[] {
  return [defineOp({
    id: "app.version",
    cli: "version",
    summary: "What this server runs: Union's version, the plugin API's, its commit and branch.",
    help: `What this server runs: version, plugin API, commit, branch, web build, pid, start time, and server process freshness.

  vau version`,
    kind: "read",
    args: [],
    run: async (): Promise<Version> => {
      const { startedOn, ...now } = await running()
      return {
        version: APP_VERSION,
        api: API_VERSION,
        ...now,
        pid: process.pid,
        started: Date.now() - Math.round(process.uptime() * 1000),
        processes: await processes([{ id: "server", commit: startedOn }]),
      }
    },
    text: (r) => [
      `Union ${r.version} (plugin API ${r.api})${r.commit ? `, ${short(r.commit)}${r.branch ? ` on ${r.branch}` : ""}` : ""}`,
      ...(r.subject ? [`Commit: ${r.subject}${r.at ? ` (${new Date(r.at).toISOString()})` : ""}`] : []),
      ...(r.web?.commit && r.commit && r.web.commit !== r.commit ? [`Web app: built from ${short(r.web.commit)}, not ${short(r.commit)}`] : []),
      ...(r.processes ?? []).map(processLine),
    ].join("\n"),
  })]
}

const processLine = (p: Process) => `${p.label}: ${p.commit ? `started on ${short(p.commit)}` : "commit unknown"}, ${p.stale === null ? `can't say if it runs the newest code (${p.why})`
  : p.stale ? `runs older code: ${p.first} changed since${p.why ? ` (${p.why})` : p.chain && p.chain.length > 1 ? ` (${p.chain.join(" > ")})` : ""}` : "nothing it runs changed since"}`
