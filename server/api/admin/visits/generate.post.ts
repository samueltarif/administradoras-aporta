import { z } from 'zod'
import type { PostgrestError } from '@supabase/supabase-js'

const bodySchema = z.object({ horizon: z.number().int().min(7).max(365).default(90) })

// Gera as visitas preventivas dos contratos ativos para os próximos dias. Repetir não duplica nada.
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  const { horizon } = await readValidatedBody(event, bodySchema.parse)
  // A função é nova e ainda não consta nos tipos gerados do banco (npm run db:types).
  const db = await userDb(event) as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown, error: PostgrestError | null }>
  }
  const { data, error } = await db.rpc('admin_generate_preventive_visits', { p_horizon_days: horizon })
  if (error) dbFail(error)
  return { created: Number(data ?? 0) }
})
