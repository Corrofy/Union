import { app } from "electron"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { CODE, SHELL } from "./identity.ts"

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const PRELOAD = path.join(ROOT, "electron", "preload.cjs")
export const DIST = path.join(ROOT, "web", "dist")
export const ICON = path.join(ROOT, "web", "public", "icon-512.png")
export const MAC = false
export const LINUX = true
export const WIN = false
export const RELEASE = app.isPackaged && !!CODE && SHELL.release === true
