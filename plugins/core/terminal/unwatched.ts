import { type Session, sessions } from "./shared.ts"

const LET_GO_AFTER = 30_000
const watchers = new Set<() => void>()

export function listChanged() { for (const fn of watchers) fn() }
export function onListChanged(fn: () => void) { watchers.add(fn); return () => watchers.delete(fn) }

export function letGoUnwatched(s: Session, after = LET_GO_AFTER) {
  clearTimeout(s.unwatched)
  if (s.clients.size || !s.backend.events) return
  s.unwatched = setTimeout(() => {
    if (s.clients.size || sessions.get(s.id) !== s) return
    clearTimeout(s.stall)
    sessions.delete(s.id)
    s.link.close()
    listChanged()
  }, after)
  s.unwatched.unref?.()
}
