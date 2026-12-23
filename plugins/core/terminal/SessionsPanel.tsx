import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Copy, SquareTerminal, X } from "lucide-react"
import {
  cn, copyText, currentWorkspace, isViewOpen, LoadingSidebarRows, menuFor, notify,
  notifyError, openView, PanelFold, SidebarHeading, SidebarRow, startDrag, useDrag, useGlide, useHold, useKeptCount,
  useHoverCard, useTick, useWorkspaceVersion, viewMenuItems, workspaceList, type MenuItem, type SidebarCtx,
} from "@union"
import { endForGood, getSessions, labelOf, subscribeSessions, type Session } from "./sessions"
import { ScreenCard } from "./Screen"

export const useSessions = () => useSyncExternalStore(subscribeSessions, getSessions)
const listed = (list: Session[] | null) => list ?? null

function Row({ s, open, tab, page, where }: { s: Session; open: boolean; tab: string; page?: boolean
  where?: string }) {
  const to = `view:terminal/${s.id}`
  const dragged = useDrag((d) => d?.item.to)
  const tip = [labelOf(s), [where && `in ${where}`, !s.clients && "detached"].filter(Boolean).join(", ")].filter(Boolean).join("\n")
  const box = useRef<HTMLDivElement>(null)
  const card = useHoverCard(box)
  return (
    <div ref={box} {...card.props} onPointerDown={(e) => startDrag(e, { from: "row", to, label: labelOf(s) })} className={cn(dragged === to && "opacity-50")}>
    <SidebarRow icon={SquareTerminal} label={labelOf(s)} open={open} active={tab === to} tip={tip} more
      data-session={s.id} data-glide={s.id} data-where={where}
      swipe={() => [{ label: "End", icon: X, danger: true, run: () => endForGood(s.id), removes: true }]}
      onContextMenu={menuFor(() => menuOf(s))}
      onClick={(e) => openView(to, { newTab: !isViewOpen(to) || e.metaKey || e.ctrlKey || e.button === 1 })}>
      {page && <span className="mr-1 max-w-[50%] truncate text-[11px] font-normal text-tertiary group-hover/row:hidden">{[where && `in ${where}`, about(s, true)].filter(Boolean).join(" · ")}</span>}
      {!page && where && <span className="mr-1 max-w-20 shrink-0 truncate text-[11px] font-normal text-tertiary group-hover/row:hidden">{where}</span>}
    </SidebarRow>
    {card.shown && <ScreenCard shown={card.shown} row={box} id={s.id} title={labelOf(s)} about={[where && `In ${where}`, about(s)].filter(Boolean).join(" · ")} />}
    </div>
  )
}

const copy = (text: string, what: string) => () => void copyText(text).then(() => notify(`Copied the ${what}`, { id: "copied" }), (e) => notifyError(e))
export function menuOf(s: Session): MenuItem[] {
  return [
    { label: "Copy terminal ID", icon: Copy, run: copy(s.id, "terminal ID") },
    ...viewMenuItems(`view:terminal/${s.id}`).map((it, i) => (i ? it : { ...it, sep: true })),
    { label: "End session", icon: X, danger: true, sep: true, run: () => endForGood(s.id) },
  ]
}

function elsewhere(): Map<string, string> {
  const desk = currentWorkspace()
  const out = new Map<string, string[]>()
  if (!desk) return new Map()
  const mine = new Set(desk.places)
  for (const w of workspaceList()) {
    if (w.n === desk.n) continue
    for (const p of w.places) if (p.startsWith("view:terminal/") && !mine.has(p)) out.set(p, [...(out.get(p) ?? []), w.label])
  }
  return new Map([...out].map(([p, names]) => [p, names.join(", ")]))
}

const placeOf = (s: Session) => `view:terminal/${s.id}`

function Rows({ list, open, tab, page }: { list: Session[]; open: boolean; tab: string; page?: boolean }) {
  useWorkspaceVersion()
  const box = useRef<HTMLDivElement>(null)
  const held = useHold(box)
  useTick(60_000, !page)
  const others = elsewhere()
  const sorted = useMemo(() => [...list].sort((a, b) => a.started - b.started), [list])
  useGlide(box, [...sorted.map((s) => s.id), "|", ...sorted.filter((s) => others.has(placeOf(s))).map((s) => s.id)].join("\n"))
  const here = sorted.filter((s) => !others.has(placeOf(s))), other = sorted.filter((s) => others.has(placeOf(s)))
  const row = (s: Session) => <Row key={s.id} s={s} open={open} tab={tab} page={page} where={others.get(placeOf(s))} />
  return (
    <div ref={box} className="flex flex-col gap-px" data-terminal-rows data-held={held || undefined}>
      {here.map(row)}
      {!!other.length && (open
        ? <div data-terminals-elsewhere data-glide="elsewhere" className={cn("flex h-6 items-end px-1.5 pb-0.5 text-[11px] font-medium text-tertiary max-md:h-8 max-md:text-[13px]", here.length && "mt-1")}>Other workspaces</div>
        : here.length > 0 && <div aria-hidden className="mx-auto my-1 h-px w-4 bg-border" />)}
      {other.map(row)}
    </div>
  )
}

export function Sessions({ open, tab }: SidebarCtx) {
  const { list: all, refused } = useSessions()
  const list = listed(all)
  const fold = useContext(PanelFold)
  const rows = useKeptCount("terminal:sessions", list?.length, 0)
  const empty = list ? !list.length : !rows
  const [peek, setPeek] = useState(false)
  useEffect(() => { if (!empty) setPeek(false) }, [empty])
  if (refused) return null
  if (!open) return list?.length ? <Rows list={list} open={false} tab={tab} /> : null
  const auto = empty && !peek
  const folded = !!fold?.collapsed || auto
  const own = fold && {
    collapsed: folded,
    toggle: () => {
      if (!empty) return fold.toggle()
      if (fold.collapsed) { fold.toggle(); setPeek(true) } else setPeek(!peek)
    },
  }
  return (
    <div className="flex shrink-0 flex-col" data-auto-folded={auto || undefined} data-panel-empty={auto || undefined}>
      <PanelFold.Provider value={own}>
        <SidebarHeading title="Terminals" open={open} />
      </PanelFold.Provider>
      {!folded && (
        <div className="flex flex-col gap-px">
          {list ? <Rows list={list} open={open} tab={tab} /> : <LoadingSidebarRows count={rows} data-terminals-loading="" />}
        </div>
      )}
    </div>
  )
}

export function SessionList() {
  const list = listed(useSessions().list)
  const rows = useKeptCount("terminal:sessions", list?.length, 0)
  return (
    <div className="flex flex-col gap-px pb-1">
      {list ? <Rows list={list} open tab="" page /> : <LoadingSidebarRows count={rows} right data-terminals-loading="" />}
    </div>
  )
}

export function about(s: Session, short?: boolean) {
  const mins = Math.max(0, Math.round((Date.now() - s.started) / 60000))
  const n = mins < 60 ? `${mins} min` : mins < 60 * 24 ? `${Math.round(mins / 60)} h` : `${Math.round(mins / 1440)} d`
  const age = short ? (mins < 1 ? "<1 min" : n) : mins < 1 ? "started just now" : `started ${n} ago`
  return [age, !s.clients && "detached"].filter(Boolean).join(" · ")
}
