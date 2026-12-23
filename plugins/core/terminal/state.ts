export type Ended = { state: "ended"; code: number; signal: number; lost: boolean; by: { keep: boolean } | null }
export type Phase = { state: "quiet" } | Ended

export const SIGHUP = 1

export type Term = {
  starting: boolean
  phase: Phase
  ending: { keep: boolean } | null
  at: number
}

export type Event =
  | { type: "start" }
  | { type: "late" }
  | { type: "end"; keep: boolean }
  | { type: "exit"; code: number; signal: number; lost: boolean }

export const fresh = (): Term => ({ starting: false, phase: { state: "quiet" }, ending: null, at: 0 })

export function step(t: Term, ev: Event, now: number): Term {
  if (t.phase.state === "ended") return t
  switch (ev.type) {
    case "start": return { ...t, starting: true }
    case "late": return { ...t, starting: false }
    case "end": return { ...t, ending: { keep: ev.keep } }
    case "exit": {
      const by = t.ending
      return {
        starting: false,
        ending: null,
        at: now,
        phase: { state: "ended", ...(by ? { code: 0, signal: SIGHUP, lost: false } : { code: ev.code, signal: ev.signal, lost: ev.lost }), by },
      }
    }
  }
}

export function label(p: Phase) {
  if (p.state === "ended") return `ended (${p.lost ? "lost" : p.signal ? `signal ${p.signal}` : `exit ${p.code}`})`
  return p.state
}

export const moved = (a: Phase, b: Phase) => a.state !== b.state

export function closes(t: Term) {
  const p = t.phase
  if (p.state === "ended") return p.by ? !p.by.keep : !p.code && !p.signal && !p.lost
  return !!t.ending && !t.ending.keep
}

export const byUs = (t: Term) => (t.phase.state === "ended" ? t.phase.by : t.ending)
