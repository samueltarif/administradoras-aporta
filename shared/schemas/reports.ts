import { z } from 'zod'

// Relatório do técnico: comprova como estava ao chegar, o que foi feito e o resultado.
export const serviceReportSchema = z.object({
  arrival_condition: z.string().trim().min(3, 'Descreva como estava ao chegar').max(4000),
  work_done: z.string().trim().min(3, 'Descreva o que foi feito').max(4000),
  result_notes: z.string().trim().max(4000).optional().transform(v => v || undefined),
  visit_id: z.uuid().optional(),
})
