# Security

Union has **no accounts and no login**: whoever can reach the server can read and write the vault.

- It listens on `127.0.0.1` by default. To use it from your phone, put it on a private network you control, such as a
  Tailscale tailnet with `tailscale serve`. Don't expose it to the internet.
- Terminal tabs run a real shell on the server's machine. The terminal socket only accepts this machine (loopback, no
  proxy headers) or, through Tailscale Serve, the machine owner's Tailscale login and logins listed in its
  settings on that machine (`allowUsers`, kept on the machine for every plugin, never in the vault). Other origins are always refused. Another machine's shell
  (Machines) is checked on the machine you asked, then again on the one that runs it.
- The app's HTTP API reads and writes the vault, so it answers like the terminal: this machine, or the owner's
  tailnet login through Tailscale Serve (and its `allowUsers`), never another site's page. Events, including those
  shown as toasts and notifications, come from this machine or its owner only. The Web clipper
  fetches only public addresses (never this machine, the local network or the tailnet), checked again on every
  redirect and DNS answer; so do Canvas's link previews.
- There is no MCP listener, external AI connector, cloud relay or account. Nothing in the app reaches a service on
  the internet at runtime; the only way in is the private network you set up yourself.
- A `union://command/<id>` link, in a note or from another app, asks before running a command that does more than
  open something: whoever wrote the link may not be you.
- The desktop app's Browser shows pages in a session of their own (their logins kept apart from the app's, and by
  default each workspace's apart from the others'), with no preload, no Node and context isolation: a page can't reach
  the app, its bridge or the machine. Pages go only to http and https addresses (mailto: opens the mail app, any other
  scheme is refused), their permission requests are refused (except writing the clipboard and notifications, which
  appear as app toasts), and downloads go to the Downloads folder.
- HTML artifacts (the core plugin HTML pages) run in a sandboxed frame (opaque origin, no network, no access to the
  API) and read the vault only through a small bridge. With the plugin off, an .html file is only its text: it's never
  served to run.
- Vault plugins run code on the server with the app's access. They're off until you turn them on in the Plugins
  page; anyone who can write your vault's hidden files could add one, so treat write access to the vault as access to
  the machine.

## Reporting a problem

Open a private security advisory on GitHub (Security > Report a vulnerability) rather than an issue.
