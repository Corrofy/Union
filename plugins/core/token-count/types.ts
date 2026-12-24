import type { Limits, Sized } from "./limits"

type TokenCountState = { limits: Limits; files: Sized[] }

declare module "@union" {
  interface PluginState { tokenCount?: TokenCountState }
}
