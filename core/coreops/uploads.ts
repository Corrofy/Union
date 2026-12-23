// Files that aren't text (a photo, a PDF) saved into the vault as attachments, and embedded in a note.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { App } from "../app.ts"
import { defineOp, type Op, type OpCtx, OpError } from "../ops.ts"
import { attachmentDir, unarchived } from "../fileprops.ts"
import { filing } from "../filing.ts"
import { localStamp, safeName } from "../vault.ts"
import { fetchPublic } from "../web.ts"
import { readFile, saveFile, uploadName } from "./routes.ts"

const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif",
  "image/svg+xml": "svg", "application/pdf": "pdf", "audio/mpeg": "mp3", "audio/mp4": "m4a", "video/mp4": "mp4", "text/csv": "csv",
}
/** A type from the file's first bytes, for when nobody said (an uploaded file comes as application/octet-stream). */
function sniff(b: Buffer): string {
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg"
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png"
  if (b.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif"
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp"
  if (b.subarray(4, 12).toString("latin1").startsWith("ftyphei")) return "image/heic"
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf"
  return ""
}

export function uploadOps(app: App): Op[] {
  return [defineOp({
    id: "file.upload",
    cli: "upload",
    summary: "Save a photo or any file into the vault (Attachments/), and embed it in a note or log.",
    help: `Saves a file that isn't text, a photo most often, as a vault file beside the others (the attachments folder),
and with note embeds it at the end of that note or log (![[name]]). Log the meal or write the note first, then upload
its photo with note set to that file's path.

The file comes as url (a public address) or data (base64, small files only), at any size. Over HTTP, a file of any size
is best sent as it is: its bytes as the body of POST /api/ops/file.upload, the parameters in the query
(curl --data-binary @photo.jpg -H 'Content-Type: application/octet-stream'
'<server>/api/ops/file.upload?name=Photo.jpg&note=...').

  vau upload ~/Desktop/chart.png --note "Notes/Garden plan.md"     a file on this machine: vau sends its bytes
  vau upload --data "$(base64 -i photo.jpg)" --name "Paprika chicken.jpg" --note "Logs/Nutrition/2026-10-04 Lunch.md"`,
    input: "the file",
    kind: "write",
    params: {
      url: { type: "string", description: "a public address to download it from" },
      data: { type: "string", description: "its bytes in base64, for a small file" },
      name: { type: "string", description: "its file name (2026-10-04 Paprika chicken.jpg); the extension is added when missing" },
      folder: { type: "string", description: "the vault folder to save it in; the attachments folder (Attachments) by default" },
      note: { type: "string", format: "path", description: "a note or log to embed it in, at its end (Logs/Nutrition/2026-10-04 Lunch.md)" },
    },
    run: async (p, ctx) => {
      const { url, data, note } = p
      const given = [url, data, ctx.input].filter((x) => x !== undefined && x !== "").length
      if (given > 1) throw new OpError("give one of `url` or `data`")
      if (!given) throw new OpError("give the file: `url` or `data` (base64)")
      const dir = data === undefined ? fs.mkdtempSync(path.join(os.tmpdir(), "union-upload-")) : null
      try {
        let bytes: Buffer | string, type = "", from = ""
        if (data !== undefined) bytes = Buffer.from(String(data).replace(/^data:[^,]*,/, ""), "base64")
        else if (ctx.input) {
          bytes = path.join(dir!, "file")
          await pipeline(ctx.input, fs.createWriteStream(bytes))
        } else {
          const src = url
          if (!src) throw new OpError("file has no url")
          bytes = path.join(dir!, "file")
          let got
          try { got = await fetchPublic(src, { to: bytes, timeout: 30_000, types: /./ }) } catch (e) { throw new OpError(`couldn't download it: ${e instanceof Error ? e.message : String(e)}`) }
          if (got.status < 200 || got.status >= 300) throw new OpError(`couldn't download it: ${got.status}`)
          if (got.cut) throw new OpError("couldn't download it: it stopped coming")
          type = got.type.split(";")[0].trim()
          from = new URL(got.url).pathname
        }
        const head = typeof bytes === "string" ? headOf(bytes) : bytes
        if (!head.length) throw new OpError("the file is empty")
        const named = String(p.name ?? "").trim() || decodeURIComponent(path.posix.basename(from)) || ""
        const mime = sniff(head) || type
        return await save(app, ctx, typeof bytes === "string" ? fs.createReadStream(bytes) : bytes, named, mime, p.folder, note)
      } finally {
        if (dir) fs.rmSync(dir, { recursive: true, force: true })
      }
    },
    text: (r) => `Saved ${r.path} (${Math.max(1, Math.round(r.bytes / 1024))} KB)${r.note ? `, embedded at the end of ${r.note}` : `: embed it with ${r.embed}`}.`,
  })]
}


const embedOf = (app: App, p: string, note = "") => app.vault.newLink({ path: p, embed: true }, note)

/** A file's first bytes (enough to tell its type). */
function headOf(p: string) {
  const fd = fs.openSync(p, "r")
  try { const b = Buffer.alloc(64); return b.subarray(0, fs.readSync(fd, b, 0, 64, 0)) } finally { fs.closeSync(fd) }
}

/** Write the bytes (in memory, or a stream of any size) as a new attachment (a taken name gets a number) and embed it at
 *  the end of `note`. */
async function save(app: App, ctx: OpCtx, bytes: Buffer | Readable, named: string, mime: string, folder?: string, note?: string) {
  const ext = EXT[mime] ?? ""
  // A nameless image (a phone's "image.jpg") is named as Obsidian names a pasted one.
  const pasted = (!named || /^image\.\w+$/i.test(named)) && (/^image\//.test(mime) || /^image\./i.test(named))
  const stem = pasted ? `Pasted image ${localStamp().replace(/\D/g, "")}` : named.replace(/\.[^.]+$/, "") || `Upload ${localStamp()}`
  let name = safeName(stem) + (path.posix.extname(named) || (ext ? `.${ext}` : ""))
  if (!/\.[a-z0-9]+$/i.test(name) && !ext) name = `${name}.bin`
  const dir = folder !== undefined ? String(folder).replace(/^\/+|\/+$/g, "") : attachmentDir(filing(app.vault).attachments, unarchived(note ?? ""))
  const f = note ? await readFile(ctx, note) : null // (before saving: a wrong note saves nothing)
  if (dir) await ctx.api("POST", "folder", { path: dir }).catch(() => {}) // (there already: fine)
  const rel = await uploadName(ctx, dir, name)
  await ctx.api("POST", "upload", { path: rel, bytes })
  const embed = embedOf(app, rel, note)
  if (f) await saveFile(ctx, { path: f.path, text: `${f.text.replace(/\s*$/, "")}\n\n${embed}\n`, base: f.text })
  return { path: rel, bytes: fs.statSync(app.vault.abs(rel)).size, type: mime || null, embed, note: note ?? null }
}
