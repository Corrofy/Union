// Where the app's own code and its servers run from. The code root is this app's bundle: there are no runtime updates.
import { app } from "electron"
import path from "node:path"
import { codeAt } from "./identity.ts"

const ROOT = app.getAppPath()

export const userData = () => app.getPath("userData")
export const compileCache = () => process.env.NODE_COMPILE_CACHE || path.join(userData(), "compile-cache")
/** The root its servers start from: the app's own folder. */
export const codeRoot = () => ROOT
/** The commit at `root` (its stamp). */
export const commitAt = (root: string) => codeAt(root)?.commit ?? null
/** Servers call this as they start; there are no store roots to hold back from collection. */
export function hold(_root: string, _pid: number, _what: string) {}
