<script setup lang="ts">
import { toast } from 'vue-sonner'
import VisitAgenda from '~/components/visits/VisitAgenda.vue'
import VisitForm from '~/components/visits/VisitForm.vue'

definePageMeta({ layout: 'admin', middleware: ['staff'] })
useHead({ title: 'Agenda · Painel A Porta Móvel' })
const agenda = useTemplateRef<{ refresh: () => Promise<void> }>('agenda')
const generating = ref(false)

async function generatePreventive() {
  generating.value = true
  try {
    const res = await api<{ created: number }>('/api/admin/visits/generate', { method: 'POST', body: { horizon: 90 } })
    toast.success(res.created ? `${res.created} visitas preventivas criadas.` : 'Nenhuma visita nova: a agenda já está em dia.')
    await agenda.value?.refresh()
  }
  catch (e) { toast.error(apiErrorMessage(e)) }
  finally { generating.value = false }
}
</script>

<template>
  <div class="space-y-6">
    <AppPageHeader title="Agenda de visitas" description="Visitas técnicas e manutenções preventivas.">
      <template #actions>
        <Button variant="outline" :disabled="generating" @click="generatePreventive">
          <Icon name="lucide:calendar-sync" /> Gerar visitas preventivas
        </Button>
      </template>
    </AppPageHeader>
    <Card><CardContent><VisitForm @saved="agenda?.refresh()" /></CardContent></Card>
    <VisitAgenda ref="agenda" staff ticket-base="/admin/chamados" />
  </div>
</template>
