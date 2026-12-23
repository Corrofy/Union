# Browser

Web pages in tabs of the desktop app. Their logins, history, extensions and bookmarks live on the computer running it,
never in the vault. In the web app a web tab links out instead.

- Tabs: `view:web/<address>` (`vau open "view:web/https://example.com"`), `view:web/@<container id>/<address>` in a
  container (`vau open <address> --container Personal`, by name). Two tabs of one address are two pages. Tab numbers
  are never reused, a restart included. `vau pin <address>` pins a page to the sidebar.
- Containers: logins of their own, in the plugin's `containers` setting:
  `[{ "id": "work", "name": "Work", "color": "orange", "sites": ["linear.app"], "lock": true }]`.
  Colours: blue, orange, green, red, purple, pink, yellow, teal, indigo, gray. `sites`: a page of one opened in no
  container opens there. `lock`: its pages need unlocking, locking again when the screen locks, sleeps or idles 15 minutes.
  A link opens in: a note's `container:` property (an id, or a name in any case) for every link followed from it, else
  its site's rule, else the workspace's `container`, else the default logins (one set, shared by every workspace). What a
  page opens stays in its container.
- Sites: `view:sites`, who's signed in to what in each container (sign out, move a login, the containers' options);
  `view:sites/<container id>` that container's alone. Dragging a page's container out of its address bar opens it.
- Bookmarks: the note `Bookmarks.md` (`type: bookmarks`; it may move): a heading per folder (`## Reading`, `### Later`
  under it), a `- [title](url)` line per bookmark. `vau bookmark <url> --title ... --folder "Reading/Later"`
  (`links` for many), `vau bookmark edit <url> --title ... --folder ... --before <url>`, `vau bookmark remove <url>`,
  `vau bookmark folder <path>` (`--rename`, `--remove`). Importing from Brave or Chrome adds history and bookmarks,
  never passwords or cookies.
- Passwords: the desktop app can open a KeePass file on this computer to list, edit and fill passwords in pages. Password
  data stays local to that machine.
- Blocked elements: `.union/plugins/web-viewer/blocked-elements.md`, a `## <site>` heading per site and a
  `` - `rule` `` line per rule (words after it a note). Rules are uBlock Origin's and Brave's syntax
  (`youtube.com##ytd-reel-shelf-renderer`; no site: every site; `:has-text()` and the other procedural ones work), and
  apply with Shields down too. `vau browser block "<site>##<selector>"` (or `--site`), `unblock <rule>`,
  `blocked [site]`. Prefer selectors that last (a custom element's name, an id, a semantic attribute), never a generated
  class. A managed extension's blocking isn't here, and nothing here gets around it.
- Site styles: `.union/plugins/web-viewer/sites/<site>.css` (its subdomains too; a host's own file, like
  `docs.google.com.css`, over its parent site's), applied before pages paint and again on save. Every declaration wins
  over the site's (the app makes it !important, in a layer), so write none. A rule setting a font (`font-family`,
  `font`) also resets the site's `font-variation-settings`, set for its own font, unless it sets them. The vault's look
  is variables: use them, not colours of your own, and on a site with colour tokens of its own map those: `--vault-background`,
  `--vault-foreground`, `--vault-card`, `--vault-popover`, `--vault-muted`, `--vault-muted-foreground`,
  `--vault-primary`, `--vault-accent`, `--vault-border` and the app's other colours, `--vault-font-ui`,
  `--vault-font-text`, `--vault-font-code`, `--vault-radius`, `--vault-color-scheme` (light or dark),
  `--vault-paper-filter` (dark: a canvas' white paper onto the card; light: none). A site's dark mode goes in
  `@media (prefers-color-scheme: dark)`. `vau browser style [site]` (`--css`, `--remove`).
- Dark pages: a page dark by its site or by its style shows as it is, each judged as it looks with its style; the rest
  get Chromium's auto dark mode. A style that darkens a canvas itself uses `--vault-paper-filter`.
- Extensions are per computer, never in the vault. Managed ones are named only by the owner, in
  `/etc/union/managed-extensions.json` (every app; root) or `managed-extensions.json` in one
  app's userData: `{ "extensions": ["<an unpacked extension's folder>", "<a Web Store id>"] }`.
