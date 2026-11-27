import { uuidParam } from '#shared/schemas/registry'
import { attachmentConfirmSchema } from '#shared/schemas/attachments'

// Passo 2 do envio: o arquivo já está no R2. Aqui o servidor confere que ele existe, tem o tamanho
// declarado e o conteúdo bate com o tipo (assinatura binária); só então registra o anexo sob RLS.
export default defineEventHandler(async (event) => {
  const access = await requireAccess(event)
  const { id } = await getValidatedRouterParams(event, uuidParam.parse)
  const body = await readValidatedBody(event, attachmentConfirmSchema.parse)
  const ext = ALLOWED_MIME[body.mime_type]
  const keyOk = ext && new RegExp(`^tickets/${id}/[0-9a-f-]{36}\\.${ext}$`).test(body.key)
  if (!keyOk) throw createError({ statusCode: 400, statusMessage: 'Arquivo inválido' })

  const db = await userDb(event)
  const ticket = await db.from('tickets').select('id').eq('id', id).maybeSingle()
  if (ticket.error) dbFail(ticket.error)
  if (!ticket.data) throw createError({ statusCode: 404, statusMessage: 'Chamado não encontrado' })

  const stored = await objectSize(event, body.key)
  if (stored === null) throw createError({ statusCode: 400, statusMessage: 'O arquivo não foi recebido. Tente novamente' })
  const reject = async (statusCode: number, statusMessage: string) => {
    await removeObject(event, body.key)
    throw createError({ statusCode, statusMessage })
  }
  if (stored !== body.size_bytes || stored > maxBytesFor(body.mime_type)) return reject(413, 'Tamanho do arquivo inválido')
  if (!contentMatches(await readObjectStart(event, body.key, SIGNATURE_BYTES), body.mime_type)) {
    return reject(415, 'O conteúdo do arquivo não corresponde ao tipo informado')
  }

  const visibility = body.visibility === 'internal' && access.staffRole ? 'internal' : 'public'
  const { data, error } = await db.from('ticket_attachments').insert({
    ticket_id: id, uploaded_by: access.userId, object_path: body.key,
    file_name: safeFileName(body.file_name, ext), mime_type: body.mime_type, size_bytes: stored, visibility,
    description: body.description || null, phase: body.phase,
  }).select('id, file_name').single()
  if (error) {
    await removeObject(event, body.key) // não deixa objeto órfão se o registro for negado
    dbFail(error)
  }
  setResponseStatus(event, 201)
  return data
})
