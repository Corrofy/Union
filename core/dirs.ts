import os from "node:os"
import path from "node:path"

const home = os.homedir()

/** Config (secrets, machine-local config). Lives in ~/.config/union. */
export const CONFIG_DIR = process.env.UNION_CONFIG || path.join(process.env.XDG_CONFIG_HOME || path.join(home, ".config"), "union")
/** Data (kept assets, disposable per-vault data). Lives in ~/.local/share/union. */
export const DATA_DIR = process.env.UNION_DATA || process.env.UNION_LOCAL || path.join(process.env.XDG_DATA_HOME || path.join(home, ".local", "share"), "union")
/** State (logs, runtime state, plugin state). Lives in ~/.local/state/union. */
export const STATE_DIR = process.env.UNION_STATE || path.join(process.env.XDG_STATE_HOME || path.join(home, ".local", "state"), "union")
/** Cache (compiled/derived files safe to delete). Lives in ~/.cache/union. */
export const CACHE_DIR = process.env.UNION_CACHE || path.join(process.env.XDG_CACHE_HOME || path.join(home, ".cache"), "union")
