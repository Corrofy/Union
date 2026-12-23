// electron-builder's config for the one Union app: a single Linux build, no separate source/update variant.
const build = require("../package.json").build

module.exports = {
  ...build,
  appId: "app.union.desktop",
  productName: "Union",
  // (Electron names the Linux window class after `name`.)
  extraMetadata: { productName: "Union", name: "union" },
  linux: {
    ...build.linux, executableName: "union",
    desktop: { ...build.linux.desktop, entry: { ...build.linux.desktop.entry, StartupWMClass: "union" } },
  },
}
