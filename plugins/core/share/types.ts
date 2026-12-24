export type SharedFolders = Record<string, { guest: string; role: "read" | "comment" | "edit"; expires: string }[]>

declare module "@union" {
  interface PluginState {
    sharedFolders?: SharedFolders
    shareLinks?: string
  }
}
