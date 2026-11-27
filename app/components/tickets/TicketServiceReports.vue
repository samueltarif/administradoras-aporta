<script setup lang="ts">
import { toast } from 'vue-sonner'
import { serviceReportSchema } from '#shared/schemas/reports'
import { fieldErrors } from '#shared/schemas/auth'
import type { TicketDetail } from './types'

const props = defineProps<{ ticketId: string, reports: TicketDetail['reports'], names: Record<string, string>, canWrite: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const form = reactive({ arrival_condition: '', work_done: '', result_notes: '' })
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const fmt = (d: string) => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

async function save() {
  const parsed = serviceReportSchema.safeParse(form)
  if (!parsed.success) { errors.value = fieldErrors(parsed.error); return }
  errors.value = {}
  saving.value = true
  try {
    await api(`/api/tickets/${props.ticketId}/reports`, { method: 'POST', body: parsed.data })
    toast.success('Relatório registrado.')
    Object.assign(form, { arrival_condition: '', work_done: '', result_notes: '' })
    emit('changed')
  }
  catch (e) { toast.error(apiErrorMessage(e)) }
  finally { saving.value = false }
}
</script>

<template>
  <div class="space-y-4">
    <ul v-if="reports.length" class="space-y-3">
      <li v-for="r in reports" :key="r.id" class="space-y-2 rounded-lg border bg-white p-3 text-sm">
        <p class="text-xs text-muted-foreground"><strong class="text-foreground">{{ names[r.author_id] ?? 'Técnico' }}</strong> · {{ fmt(r.created_at) }}</p>
        <div><p class="text-xs font-semibold text-muted-foreground uppercase">Como estava ao chegar</p><p class="whitespace-pre-line">{{ r.arrival_condition }}</p></div>
        <div><p class="text-xs font-semibold text-muted-foreground uppercase">O que foi feito</p><p class="whitespace-pre-line">{{ r.work_done }}</p></div>
        <div v-if="r.result_notes"><p class="text-xs font-semibold text-muted-foreground uppercase">Resultado</p><p class="whitespace-pre-line">{{ r.result_notes }}</p></div>
      </li>
    </ul>
    <p v-else class="text-sm text-muted-foreground">Nenhum relatório registrado.</p>
    <form v-if="canWrite" novalidate class="space-y-3 rounded-lg border bg-muted/40 p-3" @submit.prevent="save">
      <p class="text-xs text-muted-foreground">Anexe antes as fotos e vídeos (marque “Antes” ou “Depois do serviço”) e depois registre o relatório. Todos que acompanham este chamado poderão ver.</p>
      <AppField id="r-arrival" label="Como estava ao chegar" :error="errors.arrival_condition" required><Textarea id="r-arrival" v-model="form.arrival_condition" rows="3" maxlength="4000" /></AppField>
      <AppField id="r-work" label="O que foi feito" :error="errors.work_done" required><Textarea id="r-work" v-model="form.work_done" rows="3" maxlength="4000" /></AppField>
      <AppField id="r-result" label="Resultado / observações" :error="errors.result_notes"><Textarea id="r-result" v-model="form.result_notes" rows="2" maxlength="4000" /></AppField>
      <div class="flex justify-end"><Button type="submit" :disabled="saving"><Icon name="lucide:clipboard-check" /> {{ saving ? 'Salvando…' : 'Registrar relatório' }}</Button></div>
    </form>
  </div>
</template>
