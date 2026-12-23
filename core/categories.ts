export const CATEGORIES = [
  { id: "navigation", label: "Navigation" },
  { id: "writing", label: "Writing" },
  { id: "life", label: "Life" },
  { id: "health", label: "Health and fitness" },
  { id: "developer", label: "Developer" },
  { id: "formats", label: "Formats" },
  { id: "system", label: "System" },
] as const

export const OTHER = { id: "other", label: "Other" } as const

export function categoryOf(category: unknown): { id: string; label: string } {
  return CATEGORIES.find((c) => c.id === category) ?? OTHER
}

export const SWITCH_SECTIONS = ["editor"] as const
