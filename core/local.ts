import path from "node:path"
import { fileURLToPath } from "node:url"
import { CACHE_DIR, CONFIG_DIR, DATA_DIR, STATE_DIR } from "./dirs.ts"

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
/** Config (secrets). Never synced, never in the vault. */
export { CONFIG_DIR, CACHE_DIR, DATA_DIR, STATE_DIR }
export const STATE = STATE_DIR
/** This machine's own state (plugin state, caches on disk). Never synced, never in the vault. */
export const LOCAL = STATE_DIR
/** Kept/shared data (assets on disk). Never synced, never in the vault. */
export const DATA = DATA_DIR
