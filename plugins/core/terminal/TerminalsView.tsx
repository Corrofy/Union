import { useTick } from "@union"
import { SessionList, useSessions } from "./SessionsPanel"

export function TerminalsView() {
  const { list, refused } = useSessions()
  useTick()
  if (refused) return <p className="text-[15px] text-muted-foreground">This device can't open shells on the server ({refused}).</p>
  return (
    <div data-terminals-view>
      <p className="mb-4 text-[13px] text-muted-foreground max-md:text-[15px]" aria-busy={!list || undefined}>
        {!list ? <span className="shimmer">Connecting…</span> : list.length ? `${list.length} running on the server. Click one to open its tab.` : "Ctrl+` opens a terminal in a new tab."}
      </p>
      <div className="size-up-bleed"><div data-size-up>
        <SessionList />
      </div></div>
    </div>
  )
}
