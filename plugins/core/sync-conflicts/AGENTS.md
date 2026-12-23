## Sync conflicts
Conflict versions iCloud Drive kept apart when two devices changed a file at once were a macOS path: the helper that
read them needed a Mac, and that platform is gone. Union's Linux build has no iCloud conflict versions to scan; its
File history keeps versions of notes the app changed itself. The commands below belong to that removed path.
- `vau conflicts` (`--scan` to look again now) lists the files that have some; `vau sync-conflicts.read <file>` their
  text. Only the user settles them, in the note.
- `GET /api/sync-conflicts/versions?path=` (each version's `id`, `at`, `from`, `label`, `text`, `base` from File
  history and `merge`: same, clean, clashes or none); `POST /api/sync-conflicts/resolve {"path", "id"}`, owner only.
