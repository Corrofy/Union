import { useEffect, useState } from "react"
import { Copy } from "lucide-react"
import { BUILD, PAGE_STAMP, useServedBuild } from "@/core/builds"
import { fmtAgo } from "@/core/data"
import { desktop as desktopApp } from "@/core/desktop"
import { op } from "@/core/http"
import { notify } from "@/core/notify"
import { copyText } from "@/core/richmd"
import { Button } from "@/components/Button"
import { Group, Section, SettingRow } from "@/components/kit"
import { capitalize } from "@/lib/utils"
import type { Version } from "../../../core/contracts/version.ts"

const short = (sha: string) => sha.slice(0, 7)
const copy = (sha: string) => copyText(sha).then((ok) => { if (ok) notify("Copied the commit", { id: "copied" }); else notify("Couldn't copy it", { kind: "error" }) })
const here = desktopApp ? "This window" : "This page"

const Hash = ({ sha }: { sha: string }) => <span className="font-mono tabular-nums">{short(sha)}</span>

function useVersion() {
  const served = useServedBuild()
  const [v, setV] = useState<Version | null>(null)
  useEffect(() => {
    let live = true
    const ask = () => { if (!document.hidden) op<Version>("app.version").then((r) => { if (live) setV(r) }, () => {}) }
    ask()
    const timer = setInterval(ask, 30_000)
    document.addEventListener("visibilitychange", ask)
    return () => { live = false; clearInterval(timer); document.removeEventListener("visibilitychange", ask) }
  }, [served])
  return v
}

export function Running() {
  const v = useVersion()
  const served = useServedBuild()
  if (!v?.commit) return null
  const behind = !!BUILD && !!served && served !== BUILD
  const mine = PAGE_STAMP?.commit
  return (
    <Section title="Running" className="mt-6">
      <Group>
        <SettingRow label="Server" value={<Hash sha={v.commit} />} onClick={() => void copy(v.commit!)} chevron={Copy} data-settings-row="running"
          sub={[v.subject, v.at && fmtAgo(v.at)].filter(Boolean).join(" · ") || undefined} />
        {BUILD && served && (
          <SettingRow label={here} data-settings-row="running-here" value={behind ? undefined : "Up to date"}
            sub={behind ? `An older build${mine ? ` (${short(mine)})` : ""}: reload to run this one` : undefined}>
            {behind && <Button size="small" onClick={() => location.reload()}>Reload</Button>}
          </SettingRow>
        )}
        {(v.processes ?? []).map((p) => (
          <SettingRow key={p.id} label={p.label} data-settings-row={`running-process-${p.id}`}
            value={p.stale === null ? "Can't say" : p.stale ? <span className="text-[var(--orange)]">Older code</span> : "Current"}
            sub={p.stale === null ? capitalize(p.why ?? "") : p.stale ? `Runs older code: ${p.first ?? p.commit ?? p.why ?? "relaunch to run this one"}` : undefined} />
        ))}
      </Group>
    </Section>
  )
}
