import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Monitor, Moon, Sun } from "lucide-react"
import { skipOnboarding } from "@/core/bundles"
import { appShortcut, firstKeys, keyCaps, keyHint, runCommandById, sameKeys, shortcutOf, typingIn } from "@/core/commands"
import { getStore } from "@/core/data"
import { notifyError } from "@/core/notify"
import { usePageLock } from "@/core/pagelock"
import { setPrefs, usePrefs, type Theme } from "@/core/prefs"
import { openSettings, openSetup } from "@/core/apppages"
import { closeWelcome, useWelcome } from "@/core/welcome"
import { Button } from "@/components/Button"
import { Segmented } from "@/components/kit"
import { LayoutPicker } from "@/components/LayoutPicker"
import { Dots, PageFoot } from "@/components/WelcomeParts"
import { cn } from "@/lib/utils"
import { closestOf, focusableOf } from "@/core/dom"

type Page = "look" | "done"
const DOT: Record<Page, number> = { look: 0, done: 1 }
const LEARN = "switcher:open"

export const WelcomeCards = memo(function WelcomeCards() {
  const ask = useWelcome()
  return ask ? createPortal(<Welcome ask={ask} />, document.body) : null
})

function Welcome({ ask }: { ask: { firstRun: boolean; newVault: boolean } }) {
  const [trail, setTrail] = useState<Page[]>(["look"])
  const [dir, setDir] = useState<1 | -1>(1)
  const [pressed, setPressed] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const page = trail[trail.length - 1]
  usePageLock()

  useLayoutEffect(() => {
    const root = document.getElementById("root"), back = document.activeElement
    root?.setAttribute("inert", "")
    return () => { root?.removeAttribute("inert"); focusableOf(back)?.focus({ preventScroll: true }) }
  }, [])
  useEffect(() => { (card.current?.querySelector<HTMLElement>("[data-primary]") ?? card.current)?.focus({ preventScroll: true, focusVisible: false }) }, [page])

  const go = (to: Page) => { setDir(1); setTrail((t) => [...t, to]) }
  const back = trail.length > 1 ? () => { setDir(-1); setTrail((t) => t.slice(0, -1)) } : undefined

  const ending = useRef<Promise<unknown> | null>(null)
  const endOffer = () => (ending.current ??= getStore()?.bundles?.onboarding
    ? skipOnboarding().catch((e) => notifyError(e, "Couldn't set up the vault")) : Promise.resolve())
  const finish = () => {
    closeWelcome()
    void endOffer()
  }
  const next = page === "look" ? () => { void endOffer(); go("done") } : null

  const keys = (e: KeyboardEvent) => {
    e.stopPropagation()
    const n = e.nativeEvent
    if (e.key === "Escape") { e.preventDefault(); return finish() }
    const learn = firstKeys(LEARN)
    if (page === "done" && learn && sameKeys(shortcutOf(n), learn)) {
      e.preventDefault()
      if (!pressed) { setPressed(true); setTimeout(() => { finish(); runCommandById(LEARN) }, 750) }
      return
    }
    if (appShortcut(n)) { e.preventDefault(); return }
    if (e.defaultPrevented || typingIn(e.target) || closestOf(e.target, "[role=radiogroup]") || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === "ArrowRight" && next && page !== "done") { e.preventDefault(); next() }
    else if (e.key === "ArrowLeft" && back) { e.preventDefault(); back() }
  }

  return (
    <div className="welcome-scrim fixed inset-0 z-[80] grid place-items-center p-6" data-welcome-page={page} data-overlay>
      <div ref={card} role="dialog" aria-modal="true" aria-labelledby="welcome-title" tabIndex={-1} onKeyDown={keys} data-welcome={ask.firstRun ? "first-run" : ask.newVault ? "new-vault" : "again"}
        className="relative flex w-full max-w-[492px] flex-col overflow-hidden rounded-[16px] border-[0.5px] border-border bg-card text-[13px] shadow-[0_32px_80px_-16px_rgb(0_0_0/0.4),0_4px_14px_rgb(0_0_0/0.1)] outline-none animate-in fade-in zoom-in-[0.97] duration-(--motion)">
        {page !== "done" && (
          <Button size="small" look="quiet" className="absolute top-3 right-3 z-[1] h-6.5 px-2 text-[12.5px]" onClick={() => finish()} data-welcome-skip>Skip</Button>
        )}
        <div key={page} className={cn("flex min-h-[300px] flex-col justify-center px-[32px] pt-9 pb-3 animate-in fade-in duration-(--motion)", dir > 0 ? "slide-in-from-right-3" : "slide-in-from-left-3")} data-welcome-body={page}>
          {page === "look" && <LookPage />}
          {page === "done" && <DonePage pressed={pressed} finish={() => finish()} />}
        </div>
        <PageFoot className="px-5 pt-2 pb-5"
          left={back && <Button look="quiet" className="h-8 px-3 text-[13px]" onClick={back} data-welcome-back>Back</Button>}
          dots={<Dots count={2} at={DOT[page]} />}
          right={<Button look="primary" className="h-8 min-w-[92px] px-4 text-[13px]" onClick={() => next?.()} data-primary data-welcome-next>
            {page === "done" ? "Done" : "Next"}
          </Button>} />
      </div>
    </div>
  )
}

function Head({ title, children, art }: { title: string; children?: ReactNode; art?: ReactNode }) {
  return (
    <div className="flex flex-col items-center pb-6 text-center">
      {art}
      <h2 id="welcome-title" className="text-[19px] leading-[24px] font-semibold tracking-[-0.01em] text-balance">{title}</h2>
      {children && <p className="mt-1.5 max-w-[380px] text-[13px] leading-[18px] text-balance text-muted-foreground">{children}</p>}
    </div>
  )
}

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [{ value: "light", label: "Light", icon: Sun }, { value: "dark", label: "Dark", icon: Moon }, { value: "system", label: "System", icon: Monitor }]

function LookPage() {
  const { theme } = usePrefs()
  return (
    <>
      <Head title="Choose a layout">It changes behind this card as you pick. {"Settings > Appearance"} has it too.</Head>
      <LayoutPicker builtInOnly menus={false} open="none" silent describe="center" fitOneRow className="justify-center gap-x-[12px]" />
      <Segmented<Theme> label="Theme" value={theme} onChange={(t) => setPrefs({ theme: t })} options={THEMES.map((t) => ({ ...t, attrs: { "data-welcome-theme": t.value } }))}
        className="mx-auto mt-4 w-full max-w-[300px]" />
    </>
  )
}

function DonePage({ pressed, finish }: { pressed: boolean; finish: () => void }) {
  const keys = firstKeys(LEARN)
  const settings = () => { finish(); openSettings("appearance") }
  const plugins = () => { finish(); openSetup("plugins") }
  return (
    <div className="flex flex-1 flex-col items-center text-center" data-welcome-done={pressed ? "pressed" : ""}>
      <div className="flex flex-1 flex-col items-center justify-center">
      {keys && (
        <span className={cn("mb-6 flex items-center gap-1.5 transition-transform duration-(--motion-fast)", pressed && "scale-[0.96]")} aria-hidden>
          {keyCaps(keys).map((k, i) => (
            <kbd key={i} className={cn("grid h-12 min-w-12 place-items-center rounded-[10px] px-3 font-keys text-[20px] leading-none transition-[background-color,color,box-shadow] duration-(--motion)",
              pressed ? "bg-primary text-primary-foreground shadow-[0_1px_0_rgb(0_0_0/0.15)]"
                : "bg-card text-foreground shadow-[inset_0_0_0_0.5px_var(--border),0_1.5px_0_color-mix(in_oklab,var(--foreground)_14%,transparent)]")}>{k}</kbd>
          ))}
        </span>
      )}
      <h2 id="welcome-title" className="text-[19px] leading-[24px] font-semibold tracking-[-0.01em]">{pressed ? "That's the one" : "You're all set"}</h2>
      <p className="mt-1.5 text-[13px] leading-[18px] text-muted-foreground" aria-live="polite">
        {keys ? (pressed ? "It finds any note in a moment." : <>Press {keyHint(keys)} to find any note.</>) : "Your vault is ready."}
      </p>
      </div>
      <p className="pt-6 pb-1 text-[12px] leading-[16px] text-muted-foreground">
        Change the layout in <TextLink onClick={settings}>Settings</TextLink>, and add features in <TextLink onClick={plugins}>Plugins</TextLink>.
      </p>
    </div>
  )
}

const TextLink = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="cursor-pointer font-medium text-foreground underline decoration-foreground/25 underline-offset-2 hover:decoration-foreground/60 focus-visible:rounded-[3px] focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none">{children}</button>
)
