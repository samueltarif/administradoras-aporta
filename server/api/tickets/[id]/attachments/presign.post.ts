import { randomUUID } from 'node:crypto'
import { uuidParam } from '#shared/schemas/registry'
import { attachmentPresignSchema } from '#shared/schemas/attachments'

// Passo 1 do envio: confere o acesso ao chamado (RLS), valida tipo e tamanho
// e devolve um link temporário para o navegador enviar o arquivo direto ao R2.
export default defineEventHandler(async (event) => {
  await requireAccess(event)
  const { id } = await getValidatedRouterParams(event, uuidParam.parse)
  const body = await readValidatedBody(event, attachmentPresignSchema.parse)
  const ext = ALLOWED_MIME[body.mime_type]
  if (!ext) throw createError({ statusCode: 415, statusMessage: 'Envie foto (JPG, PNG, WEBP), PDF ou vídeo (MP4, MOV, WEBM)' })
  const limit = maxBytesFor(body.mime_type)
  if (body.size_bytes > limit) throw createError({ statusCode: 413, statusMessage: `Arquivo acima de ${limit / 1024 / 1024} MB` })

  const ticket = await (await userDb(event)).from('tickets').select('id').eq('id', id).maybeSingle()
  if (ticket.error) dbFail(ticket.error)
  if (!ticket.data) throw createError({ statusCode: 404, statusMessage: 'Chamado não encontrado' })

  const key = `tickets/${id}/${randomUUID()}.${ext}`
  const url = await presignUpload(event, key, body.mime_type, body.size_bytes)
  setHeader(event, 'Cache-Control', 'no-store')
  return { key, url, headers: { 'Content-Type': body.mime_type } }
})
