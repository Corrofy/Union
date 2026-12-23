// vau, the CLI, as every shim and agent config runs it: the one path that stays put.
import path from "node:path"
import { pathToFileURL } from "node:url"

const bundle = path.resolve(import.meta.dirname, "..", "..")
await import(pathToFileURL(path.join(bundle, "bin", "vau")).href)
