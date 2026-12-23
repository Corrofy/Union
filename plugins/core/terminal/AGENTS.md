## Terminal
A login shell in a tab (desktop), started in the vault's folder on the machine the server runs on. It keeps nothing in
the vault but its settings (below).
- Shells keep running when the server restarts or the app quits: they live in Union's terminal server, a process of
  their own, with their name, what they run and how they ended. A tab put back gets its screen and history again; if
  the session is gone, the tab says so.
- Terminals show pictures a command draws with the kitty graphics protocol (`kitty +kitten icat`, `chafa -f kitty`),
  as Ghostty and kitty do; PNG, JPEG, GIF and WebP files are decoded where the shell runs, so termd and every page
  show the same picture and answer the program alike.
- A shell open on two devices has the size of the last one used: going back to one (focusing its tab or window, a
  click, a key) gives it its size again.
- The sidebar's Terminals panel (also a tab, `view:terminals`) lists every running shell: click to open it, x to end
  it, right-click to copy its id. A terminal's tab shows the same name as its row.
- ``⌃` `` opens a new terminal tab, always on this machine in the vault's folder; ``⌃\`` detaches from a terminal
  attached with `vau terminal attach`. There are no buttons or commands to open one somewhere else.
- A screenshot pasted into a terminal is saved on the server's machine and its path pasted into the shell; it stays
  while the shell runs and 30 days after.
- Shells get `UNION=1`, `UNION_URL`, `UNION_VAULT`, `UNION_CLIENT` (`desktop`, `iphone` or `web`), `UNION_TERMINAL`
  (their id), `TERM=xterm-256color` and this app's `vau` first on PATH.
- `vau terminal` lists this machine's sessions (`--machine all` every machine's, `--ended` the ones that ended in the
  last hour) and the tabs showing them. A terminal is named by its id, its name or the end of its id, `<id>@<machine>`
  for another machine's (the op runs there). `vau terminal start` starts one in the background (a command alone, which
  ends with its exit code, or a shell) and answers its id (`--wait`: a command's exit code and last lines); `open` does
  it in a tab; `get` tells one's folder, command, size and what was sent into it lately; `capture` reads its screen and
  history (`--lines`, `--all`, `--format vt` or `html`); `wait` waits for it to end, for a pattern on its screen or for
  its output to go quiet; `send` types into it; `key` presses keys (C-c, Enter, Up); `rename`, `end`, `tidy` and
  `attach` manage sessions and tabs. Its events: `terminal.started` and `terminal.ended`
  (`vau events --type terminal`).
- A session can be named (Rename tab… on its tab, `vau terminal rename <id> "<name>"`: terminal.rename; without an id,
  the one you run in): its tabs on every device, its Terminals row and `vau terminal` show the name before what its
  program titles it, until it's cleared (an empty name) or the session ends.
- A shell ends when its last tab closes while it isn't running a command, or when it's ended for good (its tab's End
  session, its row's x, `vau terminal end`): its tabs close on every device. Closing a tab otherwise detaches the
  shell, which keeps running and stays in Terminals; opening the tab again attaches.
- Scrollback is set for new terminals in the settings. Copy and paste use the selection and clipboard (⌃⇧C and ⌃⇧V
  off a Mac); a long paste arrives whole.
