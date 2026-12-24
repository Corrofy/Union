// electron-builder's config for Union Nightly (npm run release:nightly, release:linux:nightly, release:win:nightly): package.json's build
// as an app of its own (id, name, icon, data, Linux package), so it installs beside Union and never shares its data.
const build = require("../package.json").build

const icon = "web/public/icon-nightly-512.png"
module.exports = {
  ...build,
  appId: "app.union.nightly",
  productName: "Union Nightly",
  // (Electron names the Linux window class after `name`, and the .deb is the package `name`.)
  extraMetadata: { productName: "Union Nightly", name: "union-nightly" },
  publish: build.publish,
  mac: { ...build.mac, icon: "electron/mac/icon-nightly.png", artifactName: "Union-Nightly-${version}-${arch}-mac.${ext}" },
  dmg: { ...build.dmg, artifactName: "Union-Nightly-${arch}.${ext}" },
  linux: {
    ...build.linux, icon, executableName: "union-nightly",
    desktop: { ...build.linux.desktop, entry: { ...build.linux.desktop.entry, StartupWMClass: "union-nightly" } },
  },
  appImage: { ...build.appImage, artifactName: "Union-Nightly-${version}-${arch}.AppImage" },
  deb: { ...build.deb, artifactName: "union-nightly_${version}_${arch}.deb" },
  // (its own ProgID for .md, so uninstalling one app never takes the other's association)
  win: { ...build.win, icon: "electron/win/icon-nightly.ico", fileAssociations: build.win.fileAssociations.map((f) => ({ ...f, name: "UnionNightly.Markdown" })) },
  nsis: { ...build.nsis, artifactName: "Union-Nightly-Setup-${version}-${arch}.${ext}" },
}
