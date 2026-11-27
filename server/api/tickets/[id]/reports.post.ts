import { serviceReportSchema } from '#shared/schemas/reports'
import { uuidParam } from '#shared/schemas/registry'

// Relatório do técnico: só a equipe grava; cliente, administradora e equipe leem (RLS).
export default defineEventHandler(async (event) => {
  const access = await requireStaff(event)
  const { id } = await getValidatedRouterParams(event, uuidParam.parse)
  const body = await readValidatedBody(event, serviceReportSchema.parse)
  const db = await userDb(event)
  const { data, error } = await db.from('ticket_service_reports')
    .insert({ ticket_id: id, author_id: access.userId, ...body }).select('id').single()
  if (error) dbFail(error)
  setResponseStatus(event, 201)
  return data
})
