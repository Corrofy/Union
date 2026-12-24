export type Now = { id: string; body: string }

declare module "@union" {
  interface PluginState { now: Now | null }
}
