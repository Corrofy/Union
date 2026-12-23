// electron-builder's config for Union Dev, the shell that runs a worktree's code (electron/dev.ts: npm run app:dev):
// an app of its own (id, name, data), so it runs beside Union Main and never shares its data.
const build = require("../package.json").build

module.exports = {
  ...build,
  appId: "app.union.dev",
  productName: "Union Dev",
  extraMetadata: { productName: "Union Dev" },
}
