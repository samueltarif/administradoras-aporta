import { inviteSchema } from '#shared/schemas/users'

// Convite: o acesso nasce de uma decisão do proprietário, nunca de contatos importados.
export default defineEventHandler(async (event) => {
  await requireStaff(event, ['owner'])
  const input = await readValidatedBody(event, inviteSchema.parse)
  const result = await createInviter(event)(input)
  if (!result.ok) throw createError({ statusCode: result.rateLimited ? 429 : 502, statusMessage: result.error })
  setResponseStatus(event, 201)
  return { userId: result.userId, emailSent: result.emailSent }
})
