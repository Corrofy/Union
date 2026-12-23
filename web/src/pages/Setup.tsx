import { useLayoutEffect, type ReactNode } from "react"
import { Puzzle } from "lucide-react"
import { showSettingsSection, type SetupTab } from "@/core/apppages"
import { useDesktop } from "@/core/platform"
import { replaceTabTarget } from "@/core/workspace"
import { PageHeader, SheetHead } from "@/components/kit"
import { RailLayout, useRail } from "@/components/RailLayout"
import { Plugins } from "@/pages/Plugins"

export function Setup({ tab, at }: { tab: SetupTab; at?: string }) {
  const rail = useRail(), desktop = useDesktop()
  useLayoutEffect(() => {
    if (!desktop || !at) return
    showSettingsSection(tab)
    replaceTabTarget(at, "settings")
  }, [desktop, at, tab])
  return (
    <div data-setup={tab}>
      <RailLayout rail={rail} page={tab} side={null}>
        <PageHeader title="Plugins" />
        <Plugins />
      </RailLayout>
    </div>
  )
}

export function PluginsPane({ top }: { top?: ReactNode }) {
  return (
    <div data-setup="plugins">
      <SheetHead icon={Puzzle} tint="var(--blue)" title="Plugins" sub="Turn features on or off" />
      {top}
      <Plugins />
    </div>
  )
}
