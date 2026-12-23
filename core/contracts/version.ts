import { z } from "zod"

const Sha = z.string()

export const Process = z.object({
  id: z.string(),
  label: z.string(),
  commit: Sha.nullable(),
  stale: z.boolean().nullable(),
  first: z.string().optional(),
  chain: z.array(z.string()).optional(),
  why: z.string().optional(),
})
export type Process = z.infer<typeof Process>

export const Version = z.looseObject({
  version: z.string(),
  api: z.number(),
  commit: Sha.nullable(),
  subject: z.string().optional(),
  at: z.number().optional(),
  branch: z.string().nullable(),
  web: z.object({ entry: z.string().nullable(), commit: Sha.nullable() }).optional(),
  pid: z.number(),
  started: z.number(),
  processes: z.array(Process).optional(),
})
export type Version = z.infer<typeof Version>
