import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export type ServiceOptions = { root: string; node: string; vault: string; port?: number; host?: string; home?: string }
export type ServicePlan = { file: string; text: string; log: string; start: string[][]; stop: string[][] }

/** systemd unquotes "..." in ExecStart and Environment (not WorkingDirectory) and expands % specifiers. */
const unitWord = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/%/g, "%%")}"`

/** The `node` on PATH when it's this one: an upgrade keeps the symlink's name, not its Cellar path. */
export function stableNode(exe: string, PATH = "") {
  const real = (p: string) => { try { return fs.realpathSync(p) } catch { return "" } }
  const me = real(exe)
  return PATH.split(path.delimiter).flatMap((d) => [path.join(d, "node")])
    .find((p) => path.isAbsolute(p) && real(p) === me) ?? exe
}

export function servicePlan(o: ServiceOptions): ServicePlan {
  const home = o.home ?? os.homedir()
  const server = path.posix.join(o.root, "server.ts")
  const extra = ["/snap/bin", "/home/linuxbrew/.linuxbrew/bin", ...[".bun/bin", ".cargo/bin", ".volta/bin", ".npm-global/bin"].map((d) => path.join(home, d))]
    .filter((d) => fs.existsSync(d))
  const PATH = [path.dirname(o.node), path.join(home, ".local", "bin"), "/usr/local/bin", "/usr/bin", "/bin", ...extra]
    .filter((d, i, all) => all.indexOf(d) === i).join(":")
  const env: Record<string, string> = { UNION_VAULT: o.vault, UNION_SERVICE: "1", PATH }
  if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = "1" // vau run by the desktop app's own Node
  if (o.port) env.PORT = String(o.port)
  if (o.host) env.HOST = o.host
  const file = path.join(home, ".config", "systemd", "user", "union.service")
  const text = `[Unit]
Description=Union server
After=network-online.target

[Service]
WorkingDirectory=${o.root.replace(/%/g, "%%")}
ExecStart=${unitWord(o.node)} ${unitWord(server)}
${Object.entries(env).map(([k, v]) => `Environment=${unitWord(`${k}=${v}`)}`).join("\n")}
Restart=always
RestartSec=3

[Install]
WantedBy=default.target
`
  // Linger keeps user units running with nobody logged in; it fails without polkit's yes, which only warns.
  return { file, text, log: "journalctl --user -u union -f",
    start: [["systemctl", "--user", "daemon-reload"], ["systemctl", "--user", "enable", "union"], ["systemctl", "--user", "restart", "union"],
      ["loginctl", "enable-linger", os.userInfo().username]],
    stop: [["systemctl", "--user", "disable", "--now", "union"]] }
}

/** Carries on past one that fails (a job that wasn't loaded yet). */
function run(cmds: string[][]) {
  const failed: string[] = []
  for (const [cmd, ...args] of cmds) {
    try {
      execFileSync(cmd, args, { stdio: "pipe", timeout: 20000 })
    } catch (e) {
      failed.push(`${[cmd, ...args].join(" ")}: ${String((e as { stderr?: Buffer }).stderr ?? e).trim().split("\n")[0]}`)
    }
  }
  return failed
}

export function installService(o: ServiceOptions) {
  const plan = servicePlan(o)
  fs.mkdirSync(path.dirname(plan.file), { recursive: true })
  fs.writeFileSync(plan.file, plan.text)
  return { ...plan, failed: run(plan.start) }
}

export function uninstallService(o: ServiceOptions) {
  const plan = servicePlan(o)
  const failed = run(plan.stop)
  fs.rmSync(plan.file, { force: true })
  run([["systemctl", "--user", "daemon-reload"]])
  return { ...plan, failed }
}

export type ServiceStatus = { installed: boolean; file: string; vault: string; url: string; running: boolean; log: string }
/** Whether the service is installed and its job running (not whether the server answers: ask its url). */
export function serviceStatus(home = os.homedir()): ServiceStatus {
  const plan = servicePlan({ root: "", node: "", vault: "", home })
  const env = serviceEnv(home)
  const installed = fs.existsSync(plan.file)
  const ask = (cmd: string, args: string[]) => { try { return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 20000 }).trim() } catch { return "" } }
  const running = !installed ? false : ask("systemctl", ["--user", "is-active", "union"]) === "active"
  return { installed, file: plan.file, vault: env.UNION_VAULT ?? "", url: `http://${env.HOST ?? "127.0.0.1"}:${env.PORT ?? 8793}`, running, log: plan.log }
}

export function serviceEnv(home = os.homedir()): Record<string, string> {
  let text = ""
  try { text = fs.readFileSync(servicePlan({ root: "", node: "", vault: "", home }).file, "utf8") } catch { return {} }
  const out: Record<string, string> = {}
  for (const m of text.matchAll(/^Environment="(\w+)=((?:[^"\\]|\\.)*)"$/gm)) out[m[1]] = m[2].replace(/\\(.)/g, "$1").replace(/%%/g, "%")
  return out
}

export const serviceVault = (home = os.homedir()) => serviceEnv(home).UNION_VAULT ?? ""
