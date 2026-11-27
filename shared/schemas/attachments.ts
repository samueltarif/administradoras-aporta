import { z } from 'zod'

const visibility = z.enum(['public', 'internal']).default('public')
const fileName = z.string().trim().min(1).max(200)
const mime = z.string().trim().max(100)
const size = z.number().int().min(1)
const description = z.string().trim().max(500).optional()
const phase = z.enum(['before', 'after', 'other']).default('other')

export const attachmentPresignSchema = z.object({ file_name: fileName, mime_type: mime, size_bytes: size })
export const attachmentConfirmSchema = attachmentPresignSchema.extend({
  key: z.string().trim().max(200),
  visibility,
  description,
  phase,
})
