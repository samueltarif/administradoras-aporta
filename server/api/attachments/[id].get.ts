import { uuidParam } from '#shared/schemas/registry'

// Download: a RLS de ticket_attachments decide se o usuário vê o anexo; o link do R2 dura 60 s.
export default defineEventHandler(async (event) => {
  await requireAccess(event)
  const { id } = await getValidatedRouterParams(event, uuidParam.parse)
  const db = await userDb(event)
  const { data, error } = await db.from('ticket_attachments').select('object_path, file_name').eq('id', id).maybeSingle()
  if (error) dbFail(error)
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Anexo não encontrado' })
  const url = await presignDownload(event, data.object_path, data.file_name)
  setHeader(event, 'Cache-Control', 'no-store')
  return sendRedirect(event, url, 302)
})
