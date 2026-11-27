import { bulkInviteSchema } from '#shared/schemas/users'

// Convites em lote (administradoras e clientes). Só proprietário; nunca concede acesso de equipe.
export default defineEventHandler(async (event) => {
  await requireStaff(event, ['owner'])
  const { items } = await readValidatedBody(event, bulkInviteSchema.parse)
  const invite = createInviter(event)
  const results: { email: string, ok: boolean, emailSent?: boolean, error?: string }[] = []
  let stopped = false
  for (const item of items) {
    if (stopped) { results.push({ email: item.email, ok: false, error: 'Não tentado (limite de e-mails atingido).' }); continue }
    const r = await invite(item)
    if (r.rateLimited) stopped = true
    results.push({ email: item.email, ok: r.ok, emailSent: r.emailSent, error: r.error })
    await new Promise(res => setTimeout(res, 400))
  }
  return { results, sent: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length }
})
