import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Alias, type Plugin } from 'vite'
import base, { bootGroups, pluginIcons, pluginModules } from './vite.config.ts'
import { MACHINE } from './web/demo/machine.ts'

// npm run build:demo (web/demo/CLAUDE.md). Real paths: Vite sees each module at its real one, so a folder reached
// through a link still matches.
const real = (p: string) => fs.realpathSync.native(p)
const ROOT = real(import.meta.dirname)
/** `file`'s path under `dir` with / (it's a module URL's), or null when it isn't under it. */
const under = (dir: string, file: string) => {
  const rel = path.relative(dir, file)
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel.split(path.sep).join('/') : null
}
const node = (file: string) => path.join(ROOT, 'web/demo/node', file)
const STUBBED = ['node:child_process', 'node:http', 'node:https', 'node:http2', 'node:net', 'node:dns', 'node:readline', 'node:module',
  'node:perf_hooks', 'node:inspector/promises', 'node:zlib', 'node:sqlite', 'ws', 'node-pty', '@tailwindcss/node', '@tailwindcss/oxide', 'rolldown']
const ALIASES: Alias[] = [
  ...Object.entries({ fs: 'fs.ts', path: 'path.ts', crypto: 'crypto.ts', os: 'os.ts', url: 'url.ts', util: 'util.ts', async_hooks: 'async_hooks.ts',
    'timers/promises': 'timers.ts', events: 'events.ts', 'stream/promises': 'stream.ts', stream: 'stream.ts' }).map(([m, file]) => ({ find: `node:${m}`, replacement: node(file) })),
  ...STUBBED.map((m) => ({ find: new RegExp(`^${m}$`), replacement: node('stub.ts') })),
  // (a vault plugin's backend imports the core as @union/core/<name>.ts)
  { find: /^@union\/core\/(\w+)(?:\.ts)?$/, replacement: path.join(ROOT, 'core/$1.ts') },
]

const MODULES = [path.join(ROOT, 'plugins/core')]


/** A module's file at its real path, or null for a virtual one. */
const realFile = (id: string) => {
  const file = id.replace(/\?.*$/, '')
  if (!path.isAbsolute(file)) return null
  try { return real(file) } catch { return file }
}

/** A server module in the worker still asking import.meta where it is gets the worker's URL, and the demo crashes as it
 *  starts: the build fails instead, naming them (only the page's own code and packages may ask). */
function noModuleUrls(): Plugin {
  const left = new Set<string>()
  return {
    name: 'union-demo-no-module-urls',
    transform: {
      order: 'post',
      handler(code, id) {
        // (code: a file imported as text, ?raw, may well mention it)
        const file = /\.[cm]?[jt]sx?$/.test(id) ? realFile(id) : null
        if (!file || file.split(path.sep).join('/').includes('/node_modules/') || under(path.join(ROOT, 'web'), file)) return
        if (/\bimport\.meta\.(url|dirname|filename|resolve)\b/.test(code)) left.add(under(ROOT, file) ?? file)
      },
    },
    buildEnd() {
      if (left.size) this.error(`the demo's server modules must see themselves at /app (demoServer), but these still ask import.meta: ${[...left].sort().join(', ')}`)
    },
  }
}

/** The server's modules in the worker, each at /app as in the repo; virtual:demo-plugin-files names the backends left
 *  out (they need a machine). One chunk: WebKit runs a worker's script again when a chunk imports it. */
function demoServer(): Plugin {
  const dirs = fs.readdirSync(path.join(ROOT, 'plugins/core')).filter((d) => !MACHINE.includes(d))
    .map((d) => ({ id: d, dir: path.join(ROOT, 'plugins/core', d) }))
    .filter((d) => fs.existsSync(path.join(d.dir, 'plugin.ts')))
  return {
    name: 'union-demo-server',
    resolveId: (id) => (id.startsWith('virtual:demo-') ? '\0' + id : null),
    load(id) {
      const files = dirs.map((d) => `/app/plugins/core/${d.id}/plugin.ts`)
      if (id === '\0virtual:demo-plugin-files') return `export default ${JSON.stringify(files)}\nexport const loaded = {}`
      if (id !== '\0virtual:demo-plugins') return
      return dirs.map((d, i) => `import * as p${i} from ${JSON.stringify(path.join(d.dir, 'plugin.ts'))}`).join('\n') +
        `\nimport { loaded } from "virtual:demo-plugin-files"\nObject.assign(loaded, {${files.map((f, i) => `${JSON.stringify(f)}: p${i}`).join(', ')}})`
    },
    transform(code, id) {
      const file = realFile(id)
      const rel = file && under(ROOT, file)
      if (!rel || !/^(core|plugins)\/.*\.ts$/.test(rel)) return
      const app = `/app/${rel}`
      let out = `const __vauModuleUrl = ${JSON.stringify(`file://${app}`)};\n` + code.replaceAll('import.meta.url', '__vauModuleUrl')
        .replaceAll('import.meta.dirname', JSON.stringify(path.posix.dirname(app))).replaceAll('import.meta.filename', JSON.stringify(app))
      if (rel === 'core/plugins.ts') out = 'import { loaded as __demoPlugins } from "virtual:demo-plugin-files";\n' + out.replace('import(pathToFileURL(file).href)', 'Promise.resolve(__demoPlugins[file])')
      return out
    },
  }
}

/** The app starts once the demo has (web/demo/boot.ts: main.tsx's first import, which waits for its server). */
const demoEntry = (): Plugin => ({
  name: 'union-demo-entry',
  transform: (code, id) => (realFile(id) === path.join(ROOT, 'web/src/main.tsx') ? `import ${JSON.stringify(path.join(ROOT, 'web/demo/boot.ts'))}\n${code}` : undefined),
  // ?theme=light (or dark) pins the look for the site's embed, and the page can switch it (union-demo:theme). Before
  // any of the app's code: its chunks read the system's look as they load.
  // (and without index.html's early read of the state: here the server answers once boot.ts has started it)
  transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <script>${PIN_THEME}</script>`).replace(/<script id="vau-early">[\s\S]*?<\/script>/, ''),
})

const PIN_THEME = `(() => {
  let pin = new URLSearchParams(location.search).get("theme")
  if (pin !== "light" && pin !== "dark") return
  const real = matchMedia.bind(window), heard = new Set()
  class Pinned extends EventTarget {
    constructor(media) { super(); this.media = media; this.onchange = null }
    get matches() { return this.media.includes("dark") === (pin === "dark") }
    addEventListener(type, fn, o) { heard.add(this); super.addEventListener(type, fn, o) }
    addListener(fn) { this.addEventListener("change", fn) }
    removeListener(fn) { this.removeEventListener("change", fn) }
  }
  window.matchMedia = (q) => (q.includes("prefers-color-scheme") ? new Pinned(q) : real(q))
  addEventListener("message", (e) => {
    const to = e.data?.theme
    if (e.origin !== location.origin || e.data?.type !== "union-demo:theme" || (to !== "light" && to !== "dark") || to === pin) return
    pin = to
    for (const m of heard) { const ev = new MediaQueryListEvent("change", { media: m.media, matches: m.matches }); m.dispatchEvent(ev); m.onchange?.(ev) }
  })
})()`

// (the base's resolvers know only the app's own plugins; the demo isn't deployed to phones, so its files keep Vite's names)
const own = new Set(['union-plugin-modules', 'union-plugin-icons', 'union-stable-chunks'])
export default defineConfig({
  ...base,
  plugins: [pluginModules(MODULES), pluginIcons(),
    ...(base.plugins ?? []).filter((p) => !(p && 'name' in p && own.has(p.name))), demoEntry()],
  define: { ...base.define, __UNION_DEMO__: "true" },
  resolve: { alias: [...ALIASES, ...Object.entries(base.resolve?.alias ?? {}).map(([find, replacement]) => ({ find, replacement }))] },
  worker: { format: 'es', plugins: () => [pluginModules(MODULES), demoServer(), noModuleUrls()] },
  build: {
    ...base.build, outDir: 'dist-demo', emptyOutDir: true, chunkSizeWarningLimit: 4000, minify: process.env.DEMO_MINIFY !== '0',
    rollupOptions: {
      input: { main: path.join(ROOT, 'web/index.html'), sw: path.join(ROOT, 'web/demo/sw.ts') },
      output: { entryFileNames: (c) => (c.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'), codeSplitting: { groups: bootGroups } },
      onwarn: base.build?.rollupOptions?.onwarn,
    },
  },
})
