import { lazy, Suspense } from "react"
import { Arriving } from "@union"
import { Search, SquareTerminal, SquareX } from "lucide-react"
import { definePlugin, isMac, isViewOpen, openTerminal, openView } from "@union"
import { current, endForGood, sessionById, tabClosed } from "./sessions"
import { TerminalsView } from "./TerminalsView"
import { vtModule } from "./vt/wasm"
import { TERMINAL_POINTS } from "./font"

let chunk: Promise<typeof import("./Terminal")> | null = null
const preload = () => (chunk ??= Promise.all([import("./Terminal"), vtModule()]).then(([m]) => m))
const TerminalView = lazy(preload)

const openTab = (to: string) => openView(to, { newTab: !isViewOpen(to) })

function terminalHere() {
  const at = document.activeElement?.closest("[data-terminal-view]")
  if (at) return at
  return document.querySelector("dialog[open]") ? null : document.querySelector("#main-scroll [data-terminal-view]")
}

export default definePlugin({
  views: {
    terminal: {
      icon: SquareTerminal,
      iconFor: () => SquareTerminal,
      title: (arg) => {
        const s = sessionById(arg)
        const label = s?.name ?? "Terminal"
        const on = s?.machineLabel ?? (arg.includes("@") ? arg.slice(arg.indexOf("@") + 1) : "")
        return on ? `${label} · ${on}` : label
      },
      tabPicture: (arg) => (sessionById(arg || "main") ? null : null),
      full: true,
      keepsTab: true,
      onClose: (arg) => tabClosed(arg || "main"),
      tabMenu: (arg) => [{ label: "End session", icon: SquareX, danger: true, run: () => endForGood(arg || "main") }],
      render: ({ arg, focused, close }) => (
        <Suspense fallback={<Arriving />}>
          <TerminalView key={arg} id={arg || "main"} focused={focused} close={close} />
        </Suspense>
      ),
    },
    terminals: { icon: SquareTerminal, title: () => "Terminals", render: () => <TerminalsView /> },
  },
  textSizes: { terminal: { label: "Terminal", sub: "Terminals' text: more or fewer columns", points: TERMINAL_POINTS } },
  commands: [
    { id: "terminal:open", name: "Open terminal in new tab", words: "new shell", keys: ["Ctrl+`"], run: () => openTerminal(), icon: SquareTerminal },
    { id: "terminal:open-list", name: "Open terminals in a tab", run: () => openTab("view:terminals") },
    // Off a Mac ⌃F is the shell's (forward a character): ⌃⇧F, as terminals there have it.
    { id: "terminal:find", name: "Find in terminal", keys: isMac ? ["Mod+F"] : ["Ctrl+Shift+F"], when: () => !!terminalHere(),
      run: () => { const v = terminalHere(); if (v) return preload().then((m) => m.openFind(v)) }, icon: Search },
    { id: "terminal:end", name: "End terminal session", when: () => !!current(), run: () => { const c = current(); if (c) void endForGood(c.id) }, icon: SquareX },
  ],
})
