# Version history

A file's earlier versions: who wrote each (You, another app or device), what each changed marked in the note (words
added and taken out, blocks added and removed), and Restore this version, with Undo.

## Sub-features
- `writers`: each version names who wrote it; consecutive ones by the same writer within an hour fold under one (+N).
- `changes`: Show changes marks what that version changed against the one before; off, the version as it read.
- `restore`: Restore this version writes it back (the file's text before kept as a version); the toast's Undo puts it back.
- `stepper`: on a phone, Older version and Newer version step through them; All versions opens the list.

## How to get to it (user POV)
- A file's menu (desktop: the tab's or the file's; phone: More, then More), Open version history.
- The palette's Open version history for the current file.

## Driving it with vv
Preconditions: `vv vau plugin on activity` (who wrote what comes from Activity), then make versions: a write as the
user (`curl -X PUT <base>/api/file -H 'X-Union-Client: app/desktop' -d '{"path":"Notes/X.md","text":"..."}'`) and
two `vv vau edit`.

- **List.** `vv open '#view/history%2FNotes%2FX.md'`. `vv eval '[...document.querySelectorAll("[data-history-entry]")]
  .map(e => e.textContent)'`: Current version first, then the older ones.
- **Changes.** `vv click --sel '[data-history-entry="<t>"]'`: `[data-history-text] ins` holds the added words.
- **Restore.** `vv click --role button --name "Restore this version"`; `vv vau read Notes/X.md` is that version.
  `vv click --role button --name Undo`: the text before is back.
- **Phone.** `vv viewport phone`: `vv click --role button --name "Older version"`, `--name "All versions"`.
