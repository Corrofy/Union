import fs from "node:fs"
import path from "node:path"
import type { VaultTest } from "./harness.ts"
import { isObj } from "../../../core/values.ts"

type Listed = { id: string; on?: boolean; loaded?: boolean; hash?: string; approval?: { state?: string } }
const listed = (p: unknown): p is Listed => isObj(p) && typeof p.id === "string"
const anchorageOf = (x: unknown): Listed | undefined => Array.isArray(x)
  ? x.find((p: unknown): p is Listed => listed(p) && p.id === "anchorage") : undefined

export default async ($: VaultTest) => {
  const { ON, api, check, exists, read, tmp, vault } = $
  const source = path.join(tmp, "local-plugins", "anchorage")
  const files = {
    "manifest.json": JSON.stringify({ id: "anchorage", name: "Anchorage", description: "Made up: where boats wait.", version: "1.0.0",
      repo: "Alice/anchorage", disclosures: {} }),
    "plugin.ts": 'import { Plugin } from "@union/core/plugins.ts"\nexport const plugin = new Plugin(import.meta.url)\n' +
      'plugin.route("GET", "anchorage", () => ({ from: "a local folder" }))\n',
  }
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(source, f)), { recursive: true })
    fs.writeFileSync(path.join(source, f), text)
  }

  const [bad, badBody] = await api("POST", "ops/plugin.install", { source: "alice/anchorage" })
  check("install: a remote-looking source is refused", bad === 422 && /local plugin folder/.test(String(badBody.error)), [bad, badBody])

  const [st, r] = await api("POST", "ops/plugin.install", { source })
  check("install: a local folder is copied into the vault", st === 200 && r.id === "anchorage" && r.version === "1.0.0" && r.folder === ".union/plugins/anchorage" &&
    exists(".union/plugins/anchorage/manifest.json") && exists(".union/plugins/anchorage/plugin.ts"), [st, r])
  const lock = JSON.parse(read(".union/plugins-lock.json")).anchorage
  check("install: its lock says where it came from, not a tag, commit or history", lock?.source === source && lock?.version === "1.0.0" &&
    typeof lock?.hash === "string" && typeof lock?.installed === "string" && !("tag" in lock) && !("commit" in lock) &&
    !("history" in lock) && !("moved" in lock) && !("skip" in lock), lock)

  const [dup, dupBody] = await api("POST", "ops/plugin.install", { source })
  check("install: installing the same plugin twice is refused", dup === 409 && /already/.test(String(dupBody.error)), [dup, dupBody])

  await api("PUT", "config/plugins", { ...vault.config("plugins"), enabled: [...ON, "anchorage"] })
  const all = (await api("GET", "plugins"))[1]
  let a = anchorageOf(all)
  check("install: it's on in the vault but waits for this machine's yes", a?.on === true && a.loaded === false && a.approval?.state === "new" &&
    (await api("GET", "anchorage"))[0] === 404, a)
  const [allowed] = await api("POST", "ops/plugin.allow", { id: "anchorage", hash: a?.hash })
  const [, got] = await api("GET", "anchorage")
  a = anchorageOf((await api("GET", "plugins"))[1])
  check("install: allowed, it runs from its copied files", allowed === 200 && a?.loaded === true && !a.approval && got.from === "a local folder", [allowed, got, a])

  const [gone] = await api("POST", "ops/plugin.uninstall", { id: "anchorage" })
  check("install: uninstall forgets where it came from", gone === 200 && !exists(".union/plugins/anchorage/manifest.json") && !vault.config("plugins-lock").anchorage,
    [gone, vault.config("plugins-lock")])
  await api("PUT", "config/plugins", { ...vault.config("plugins"), enabled: ON })
}
