# Notes for `web/demo/`

The web demo (`npm run build:demo`): the whole app in a browser, no server, on the sandbox vault.

- It runs the real server, not a copy: `worker.ts` runs `core/app.ts` in a worker; `sw.ts` routes the page's requests
  to it. The UI is the app's own.
- Node in the browser (`node/`): `fs` is a folder tree in memory, kept in IndexedDB. What can't run in a browser
  (processes, sockets) is `node/stub.ts`.
- The demo bundles every import the core reaches, lazy ones too. A server-only heavy module (the module graph's parser)
  comes from `server.ts` through a hook (`core/update/graph.ts`), never imported by the core; `npm run check` fails when
  the demo's reach (`node tools/closure.ts --entry demo`) has `core/update/closure.ts`.
- Only this checkout's `plugins/core` are built in; `fitForDemo` drops a bundle's plugin folders, which would run code
  the browser can't.
- Browsers can't follow an AsyncLocalStorage across awaits, so the worker answers one request at a time.
- What needs a machine (terminals, machines, activity, recording, the clipper and the calendar) is `machine.ts`: off in
  the demo, in every bundle it applies too (their panels left out), and the page says so rather than leaving it to look
  broken. What's `SHOWN` there (Activity and Machines) is drawn with made-up data (`mockLive`, answered in the page by
  `boot.ts`); nothing of theirs runs.
- A bundle named by `?bundle=<id>` is one the demo has: an app bundle, or one imported from a local JSON file. Remote
  bundle links and browser-side GitHub fetching are not part of this local-only flow.
- Each bundle's page (`?bundle=<id>`) is a space of its own (`space.ts`): its vault in IndexedDB, the app's
  localStorage and sessionStorage keys, its drafts. So no page shows what another bundle left (Glass is a look no layout
  undoes), and Reset starts that bundle again. union.com's home page and `/demo` share the main one.
- Research is a space of its own too, on a researcher's made-up vault (`research.ts`, `researchfiles.ts`: the files in
  `research/`, real works cited) instead of the sample, its paper open first; picking it, or another layout from it,
  reloads the page into the other space. Its bundle brings no example files: in a real vault, or the sample, it adds only
  its guide.
- Only the app's bundles are on offer: this checkout's `bundles/zen` and `bundles/research`, or one imported from a local
  JSON file. There is no Browser bundle and no live-site preview.
