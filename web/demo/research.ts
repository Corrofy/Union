export const RESEARCH = "research"
export const PAPER = "Papers/Paper machines/Draft.md"

export function spaceOf(asked: string | null): string {
  const b = (asked ?? "").toLowerCase()
  if (b === RESEARCH) return RESEARCH
  return ""
}
