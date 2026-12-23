// electron-builder's afterPack on Linux: stamp the shell with the name and id it was packaged as, then flip Electron's
// cookie-encryption fuse (import the new code lazily: the packager runs this in plain Node). There is no code signing:
// Linux builds neither need a Developer ID nor are notarized.
const fs = require("node:fs")
const path = require("node:path")

/** The name and id it's packaged as, into the shell.json stamp.ts wrote (electron/identity.ts): its userData. */
function stampShell(context) {
  const { id, productName } = context.packager.appInfo
  const res = path.join(context.appOutDir, "resources", "app")
  const file = path.join(res, "electron", "shell.json")
  let stamped = {}
  try { stamped = JSON.parse(fs.readFileSync(file, "utf8")) } catch { /* not stamped: a name and id still */ }
  const shell = { ...stamped, appId: id, productName }
  fs.writeFileSync(file, JSON.stringify(shell, null, 2) + "\n")
  return shell
}

// The cookie encryption fuse (EnableCookieEncryption) flips before signing, as a change after breaks the signature. A
// build without it drops every cookie: update.sh (it greps this file) never goes back to one; start.ts sets it.
async function fuses(context, shell) {
  const { FuseVersion, FuseV1Options } = require("@electron/fuses")
  await context.packager.addElectronFuses(context, { version: FuseVersion.V1, [FuseV1Options.EnableCookieEncryption]: true,
    // (NODE_OPTIONS and --inspect are ignored, by the servers and terminals run as Node too: nothing they start may use
    // them; but Union Dev's --inspect is on, so the desktop QA drives the packaged app as agents verify against it)
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false, [FuseV1Options.EnableNodeCliInspectArguments]: shell.channel === "dev" })
}

exports.default = async function afterPack(context) {
  await fuses(context, stampShell(context))
}

exports.stampShell = stampShell
