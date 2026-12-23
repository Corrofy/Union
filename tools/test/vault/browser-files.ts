import type { VaultTest } from "./harness.ts"

export default async ($: VaultTest) => {
  const { api, check, exists, read, vault, write } = $
  {
    // The desktop app's own windows (electron/apppermissions.ts): what each page may do in the browser engine.
    const { permissionFor, whose } = await import("../../../electron/apppermissions.ts")
    const remotes = ["https://studio.tail1234.ts.net:8447"], dist = "/App/web/dist"
    const at = (u: string, perm: string) => permissionFor(perm, whose(u, remotes, dist, [8793]))
    check("desktop permissions: the app's page gets the microphone and pasting, another machine's asks, anyone else's nothing",
      at("http://127.0.0.1:8793/", "media") === "allow" && at("http://127.0.0.1:8793/", "clipboard-read") === "allow" && at("file:///App/web/dist/onboarding.html", "clipboard-sanitized-write") === "allow" &&
      at("https://studio.tail1234.ts.net:8447/", "media") === "ask" && at("https://studio.tail1234.ts.net:8447/", "geolocation") === "ask" && at("https://studio.tail1234.ts.net:8447/", "notifications") === "allow" &&
      at("https://evil.example/", "media") === "deny" && at("https://www.youtube.com/embed/x", "clipboard-read") === "deny" && at("https://www.youtube.com/embed/x", "fullscreen") === "allow" && at("file:///Users/a/x.html", "media") === "deny" &&
      at("http://127.0.0.1:8793/", "display-capture") === "deny" && at("http://127.0.0.1:8793/", "hid") === "deny" && at("https://studio.tail1234.ts.net:8447.evil.example/", "media") === "deny")
    check("desktop permissions: another program's page on this machine is anyone's, not the app's",
      at("http://127.0.0.1:3000/", "media") === "deny" && at("http://localhost:5000/", "clipboard-read") === "deny" && at("http://localhost:8793/", "media") === "allow")
    const { anywhere, HAS } = await import("../../../electron/browser/historyrows.ts")
    const { DatabaseSync } = await import("node:sqlite")
    const db = new DatabaseSync(":memory:")
    db.exec("CREATE TABLE u (url TEXT)")
    for (const u of ["https://GitHub.com/a", "https://shop.test/50%_off", "https://shop.test/50xxoff", "https://a.test/x\\y"]) db.prepare("INSERT INTO u VALUES (?)").run(u)
    const like = (w: string) => db.prepare(`SELECT url FROM u WHERE ${HAS("url")}`).all(anywhere(w)).map((r) => String(r.url))
    check("browser history: a word is found anywhere in any ASCII case, and %, _ and \\ in it are only themselves",
      JSON.stringify([like("github"), like("50%_"), like("x\\y")]) === JSON.stringify([["https://GitHub.com/a"], ["https://shop.test/50%_off"], ["https://a.test/x\\y"]]), [like("github"), like("50%_"), like("x\\y")])
    // An extension's offscreen document (electron/browser/extapi.ts) is one of its own pages, as in Chrome.
    const { extensionPage } = await import("../../../electron/browser/crx.ts")
    const id = "abcdefghijklmnopabcdefghijklmnop"
    check("extensions: an offscreen document is only the extension's own page",
      extensionPage(id, "offscreen.html") === `chrome-extension://${id}/offscreen.html` && extensionPage(id, "/a/b.html?x=1") === `chrome-extension://${id}/a/b.html?x=1` &&
      extensionPage(id, `chrome-extension://${id}/o.html`) === `chrome-extension://${id}/o.html` && extensionPage(id, "https://example.com/") === null &&
      extensionPage(id, "//example.com/x") === null && extensionPage(id, `chrome-extension://${"b".repeat(32)}/o.html`) === null &&
      extensionPage(id, `chrome-extension://${id}@example.com/`) === null && extensionPage(id, "file:///etc/hosts") === null && extensionPage(id, "javascript:alert(1)") === null,
      [extensionPage(id, "//example.com/x"), extensionPage(id, "https://example.com/")])
  }
  // The Browser's blocked-elements list is a vault file: a note moved there once, its rules and site styles read
  // by the plugin (elements.ts, sitestyles.ts) whether or not a machine has the Browser on.
  const LIST = ".union/plugins/web-viewer/blocked-elements.md"
  const { DONE, migrate } = await import("../../../core/migrations.ts")
  write("Blocked elements.md", "---\ntype: blocked-elements\n---\n\n## youtube.com\n\n- `youtube.com##ytd-reel-shelf-renderer` Shorts\n")
  vault.patchConfig("migrations", { done: DONE.filter((d) => d !== "blocked-elements-2026-10") })
  await migrate(vault, false)
  check("the blocked elements note moves into the Browser's list, as it was, the note to the trash",
    !exists("Blocked elements.md") && read(LIST) === "## youtube.com\n\n- `youtube.com##ytd-reel-shelf-renderer` Shorts\n", exists(LIST) ? read(LIST) : null)
  await vault.sync()
  {
    const { addRule, makeRule, onSite, readRules, removeRule } = await import("../../../plugins/core/web-viewer/elements.ts")
    const { siteName, styleFile, template, winning } = await import("../../../plugins/core/web-viewer/sitestyles.ts")
    const body = read(LIST)
    const rule = makeRule("#related", "https://www.YouTube.com/watch?v=1")!
    const added = addRule(body, rule)
    check("browser rules: the note's rule is read, a URL and selector make one for that site, hiding adds and shows it again",
      JSON.stringify(readRules(body)) === JSON.stringify([{ rule: "youtube.com##ytd-reel-shelf-renderer", site: "youtube.com", selector: "ytd-reel-shelf-renderer" }]) &&
      rule.rule === "youtube.com###related" && added.added && readRules(added.body).length === 2 &&
      removeRule(added.body, rule.rule).body === body && onSite("www.youtube.com", "youtube.com") && !onSite("evil.example", "youtube.com"),
      [rule, added, removeRule(added.body, rule.rule)])
    check("browser styles: a site comes from its URL, its file and template are its own, and its CSS wins over the site's",
      siteName("https://www.YouTube.com/watch?v=1") === "youtube.com" && siteName("not a site") === "" &&
      styleFile("youtube.com") === ".union/plugins/web-viewer/sites/youtube.com.css" && template("youtube.com").includes("--vault-background") &&
      winning("html { background: red }") === "html { background: red !important}" &&
      winning("body { font-family: serif; color: red }").includes("font-variation-settings: normal !important"),
      [siteName("https://www.YouTube.com/watch?v=1"), winning("html { background: red }")])
    const [, state] = await api("GET", "state")
    check("the store has the list's rules",
      JSON.stringify(state.blockedElements.map((x: { rule: string }) => x.rule)) === JSON.stringify(["youtube.com##ytd-reel-shelf-renderer"]), state.blockedElements)
  }

  {
    // What the desktop app tells the server unasked reaches who listens (core/desktopapp.ts).
    const { onDesktopEvent } = await import("../../../core/desktopapp.ts")
    const heard: unknown[] = []
    const stop = onDesktopEvent((name, data) => heard.push([name, data]))
    const tell = (data: unknown) => (process.emit as (e: string, m: unknown) => boolean)("message", { type: "desktop:event", name: "live:state", data })
    tell({ tab: 3 })
    stop()
    tell({ tab: 4 })
    check("desktop events reach a listener till it stops", JSON.stringify(heard) === JSON.stringify([["live:state", { tab: 3 }]]), heard)
  }
  {
    const { pageFiles } = await import("../../../core/pagefiles.ts")
    write("Attachments/Lighthouse.png", "PNGish")
    const got = await pageFiles(["Attachments/Lighthouse.png"], (f) => vault.abs(f))
    const why = (p: Promise<unknown>) => p.then(() => "", (e: Error) => e.message)
    check("page upload: a vault file goes by its name and bytes; none, or one not there, says so",
      got[0]?.name === "Lighthouse.png" && Buffer.from(got[0].data, "base64").toString() === "PNGish" &&
      /needs `files`/.test(await why(pageFiles([], (f) => vault.abs(f)))) && /no file Attachments\/Nowhere.png/.test(await why(pageFiles("Attachments/Nowhere.png", (f) => vault.abs(f)))), got)
  }
}
