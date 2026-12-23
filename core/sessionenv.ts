import path from "node:path"

/** The app's own variables, which a shell it starts must not pass on. */
const TERMINAL = ["UNION", ...`URL VAULT CLIENT TERMINAL BIN ZDOTDIR USER_ZDOTDIR REMOTE RUN HOME HOME_AS PLUGIN_ID PLUGIN_DIR
  PLUGIN_STATE PLUGIN_EVENT ACTOR OP PARAMS_JSON SCHEDULE EVENT_JSON`.split(/\s+/).map((k) => `UNION_${k}`)]

/** Whether `k` is the server's own, which a shell it starts must not inherit: npm's, its address, Union's
 *  (not a test run's marks), Electron's node flag, tmux's and Node's compile cache. */
export const serversOwn = (k: string) => k.startsWith("npm_") || (k.startsWith("UNION_") && !/^UNION_TEST(_RUN|_HOME)?$/.test(k))
  || ["PORT", "HOST", "INIT_CWD", "TMUX", "TMUX_PANE", "ELECTRON_RUN_AS_NODE", "NODE_COMPILE_CACHE"].includes(k)

export const userZdotdir = (env: Record<string, string | undefined>) =>
  env.ZDOTDIR && env.ZDOTDIR === env.UNION_ZDOTDIR ? env.UNION_USER_ZDOTDIR : env.ZDOTDIR

/** Changes `env` in place: a shell started from Union's terminal keeps none of the app's variables. Returns the names it dropped. */
export function asFromDock(env: Record<string, string | undefined>): string[] {
  if (env.UNION !== "1") return []
  const bins = [env.UNION_BIN].filter(Boolean)
  const zdot = userZdotdir(env), ours = zdot !== env.ZDOTDIR
  const dropped = Object.keys(env).filter((k) => TERMINAL.includes(k) || (ours && k === "ZDOTDIR"))
  for (const k of dropped) delete env[k]
  if (ours && zdot) env.ZDOTDIR = zdot
  const PATH = Object.keys(env).find((k) => k.toUpperCase() === "PATH") // (Windows spells it Path)
  if (PATH && bins.length) env[PATH] = env[PATH]!.split(path.delimiter).filter((d) => !bins.includes(d)).join(path.delimiter)
  return dropped
}
