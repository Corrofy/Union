import * as B from "./bundles.ts"

export async function setUpNew(host: B.Host) {
  await host.call("PATCH", "config/pages", { pinned: [] })
  await B.apply(B.find(host.vault, B.DEFAULT_BUNDLE), host, null, false, { remember: false })
}
