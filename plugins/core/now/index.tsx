import { Compass } from "lucide-react"
import { definePlugin } from "@union"
import "./types"

export default definePlugin({
  files: { types: ["now"], icon: Compass, tint: "var(--people)" },
})
