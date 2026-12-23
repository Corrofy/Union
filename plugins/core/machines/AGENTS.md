## Machines
Your other computers running Union (one vault, many machines: the vault is the data, a machine is where things
run). The list is `.union/plugins/machines/data.json`: `{"machines": [{"id": "studio", "label": "Studio", "url":
"https://studio.example.ts.net:8447"}]}` (`id`: lowercase letters, digits and -; `url`: where its app answers, on the tailnet: a .ts.net name or a tailnet address). A server
served through Tailscale Serve adds itself once (with the Tailscale plugin on; `added` remembers it, so one you remove
stays removed); edit the labels freely. A machine without Union can be listed with `ssh`: a host or an ssh config's Host,
key login, Node and git there; the app doesn't list it. `"try": false` on any entry: `npm run verify -- --try` never runs there.
- `GET /api/machines` says which answer and what each runs (`self`: this one), with what each says of itself now: its
  OS, cores, load over the last minute, memory (MB, % free) and whether it has a desktop (where jobs go); `GET /api/machines/<id>/<path>`
  asks that machine's `GET /api/<path>` (only for this machine's owner).
- In the `machines` block and the sidebar panel, a click (or a right-click, with the panel's own menu after it) opens
  the row's menu: "Open its app" for another machine. A shell always opens here with `Ctrl+\``; a terminal id ending
  in `@<id>` is a shell another window left on that machine (workspaces save terminal tabs that way).
- A server knows which entry is itself by its address (a loopback address on its port, or its Tailscale Serve
  address), else by asking each one. Each says its vault's id (`vault`, from `vault.json`, made once): machines with
  the same one share the vault, the others have vaults of their own.

### Health
Each server samples its own machine once a minute (load, memory pressure, swap, the top processes by CPU and by
memory), kept a week on that machine, outside the vault. `vau machines health --since 6h` (`--machine <id>` for
another one) lists what held high CPU or memory and since when; a process over 80% CPU for 10 min, or memory critical
as long, is reported once in 6 hours.
