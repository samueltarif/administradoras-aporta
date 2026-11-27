import type { H3Event } from 'h3'
import { serverSupabaseServiceRole } from '#supabase/server'
import type { MembershipInput } from '#shared/schemas/users'

export interface InviteResult { ok: boolean, userId?: string, emailSent?: boolean, rateLimited?: boolean, error?: string }

// Convida (ou reaproveita) um usuário e concede o vínculo. Reutilizado pelo convite individual e em massa.
// `cache` guarda a lista de usuários existentes para não buscá-la a cada convite do lote.
export function createInviter(event: H3Event) {
  const admin = serverSupabaseServiceRole(event).auth.admin
  const origin = getRequestURL(event).origin
  let existing: Map<string, string> | undefined

  async function findExisting(email: string) {
    if (!existing) {
      const list = await admin.listUsers({ perPage: 1000 })
      existing = new Map((list.data?.users ?? []).map(u => [u.email?.toLowerCase() ?? '', u.id]))
    }
    return existing.get(email)
  }

  return async function inviteUser(input: { email: string, full_name: string, membership: MembershipInput }): Promise<InviteResult> {
    let userId = await findExisting(input.email)
    let emailSent = false
    if (!userId) {
      const invited = await admin.inviteUserByEmail(input.email, { data: { full_name: input.full_name }, redirectTo: `${origin}/confirmar` })
      if (invited.data?.user) { userId = invited.data.user.id; emailSent = true; existing?.set(input.email, userId) }
      else if (invited.error?.status === 429) return { ok: false, rateLimited: true, error: 'Limite de e-mails do Supabase atingido; tente mais tarde.' }
      else return { ok: false, error: 'Não foi possível enviar o convite.' }
    }
    try { await setMembership(event, userId, input.membership, true) }
    catch { return { ok: false, error: 'Convite enviado, mas não foi possível conceder o acesso.' } }
    return { ok: true, userId, emailSent }
  }
}
