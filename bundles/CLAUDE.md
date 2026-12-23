# Notes for `bundles/`

- A bundle (`core/bundles.ts`) is a setup of the app: a folder shaped like `.union/` plus the vault files it needs.
  Applying goes through the API's own routes, adds files only where there's none, and keeps what it changed for Restore
  (a round trip, key order too). A `local` setting is never saved or set.
- A plugin a bundle brings is a folder under `plugins/<id>/` with its manifest and code, copied into the vault when
  applied.
- The app's own bundles are Zen (`zen`) and Research (`research`), both layouts. Other layouts, packs and looks are
  local bundles in `.union/bundles/<id>/`; there is no bundled directory or remote install. `npm run check` checks a
  layout names only what the app has.
- They're layouts: each says every part any of them says, with the app's defaults filling in the rest: every key of the
  look but the user's own (`core/look.ts` PERSONAL_LOOK: theme, colours, fonts... which none says) and each editor
  (`editor.json`) or plugin setting one of them sets, so applying one leaves nothing of another (`npm run check` fails
  naming both otherwise).
- Their plugin folders are copied as files, with their pages; tests read the bundles from `UNION_BUNDLES`
  (`tools/test/official.ts`).
- Their pictures are drawn (`web/src/components/LayoutDrawings.tsx`: the built-ins by hand, others from
  `core/bundlesketch.ts`), never screenshots: a change to how a built-in looks changes its drawing.
