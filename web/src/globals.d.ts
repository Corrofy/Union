import type { DesktopApi } from "@/core/desktop"
import type { Share } from "@/core/share"
import type { TraceEvent } from "@/core/trace"

declare global {
  interface Window {
    union?: DesktopApi
    __vauEarly?: Record<string, Promise<Response>>
    __vauEarlyChunks?: Promise<void>
    __vauStarted?: boolean
    showBootError?: (error: unknown, title?: string, opts?: { fresh?: boolean; again?: boolean }) => void
    queryLocalFonts?: () => Promise<{ family: string }[]>
  }
  interface Navigator { standalone?: boolean }
  // A clone has its original's interface (the DOM's cloning steps); TypeScript's DOM types say only Node.
  interface Node { cloneNode(subtree?: boolean): this }
  var unionShare: Share | undefined
  var __vauTrace: Record<string, TraceEvent[]> | undefined
  var __vauLoadShifts: (() => unknown) | undefined
}
