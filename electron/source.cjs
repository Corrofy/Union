// electron-builder's config for Union Main, the app built from source and updating itself from main (npm run
// app:build, app:install): an app of its own (id, name, data), so a release installs beside it, never over it.
const build = require("../package.json").build

module.exports = {
  ...build,
  appId: "app.union.main",
  productName: "Union Main",
  // (Electron names the Linux window class after `name`.)
  extraMetadata: { productName: "Union Main", name: "union-main" },
  linux: {
    ...build.linux, executableName: "union-main",
    desktop: { ...build.linux.desktop, entry: { ...build.linux.desktop.entry, StartupWMClass: "union-main" } },
  },
  win: { ...build.win, fileAssociations: build.win.fileAssociations.map((f) => ({ ...f, name: "UnionMain.Markdown" })) },
}
