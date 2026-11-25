<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['staff'] })
// NuxtLink não é registrado globalmente: resolve no setup para usar em <component :is>.
const NuxtLink = resolveComponent('NuxtLink')
useHead({ title: 'Visão geral · Painel A Porta Móvel' })

interface Stats {
  customers: number, unclassified: number, managementCompanies: number, activeAssignments: number
  openTickets: number, emergencyTickets: number, activeContracts: number, upcomingVisits: number
  operations: Operations | null
}
interface Operations {
  staleTickets: number, waitingCustomer: number, ticketsToday: number, contractsExpiring30d: number
  visitsToday: number, overdueVisits: number, contractsWithoutVisit: number, avgResolutionHours: number | null
}
interface Card { label: string, value?: number, text?: string, icon: string, to?: string, tone?: string }
const { data, status, error, refresh } = useFetch<Stats>('/api/admin/stats')
const cards = computed<Card[]>(() => {
  const s = data.value
  return [
    { label: 'Clientes ativos', value: s?.customers, icon: 'lucide:building-2', to: '/admin/clientes?active=true' },
    { label: 'A classificar', value: s?.unclassified, icon: 'lucide:tag', to: '/admin/clientes?kind=unclassified', tone: s?.unclassified ? 'warning' : '' },
    { label: 'Administradoras ativas', value: s?.managementCompanies, icon: 'lucide:briefcase-business', to: '/admin/administradoras?active=true' },
    { label: 'Vínculos ativos', value: s?.activeAssignments, icon: 'lucide:link' },
    { label: 'Chamados em aberto', value: s?.openTickets, icon: 'lucide:wrench' },
    { label: 'Emergências abertas', value: s?.emergencyTickets, icon: 'lucide:siren', tone: s?.emergencyTickets ? 'danger' : '' },
    { label: 'Contratos ativos', value: s?.activeContracts, icon: 'lucide:file-check-2' },
    { label: 'Visitas agendadas', value: s?.upcomingVisits, icon: 'lucide:calendar-clock' },
  ]
})
const opCards = computed<Card[]>(() => {
  const o = data.value?.operations
  if (!o) return []
  return [
    { label: 'Chamados parados há 3+ dias', value: o.staleTickets, icon: 'lucide:clock-alert', to: '/admin/chamados', tone: o.staleTickets ? 'warning' : '' },
    { label: 'Aguardando o cliente', value: o.waitingCustomer, icon: 'lucide:hourglass', to: '/admin/chamados' },
    { label: 'Chamados abertos hoje', value: o.ticketsToday, icon: 'lucide:inbox', to: '/admin/chamados' },
    { label: 'Visitas de hoje', value: o.visitsToday, icon: 'lucide:calendar-check', to: '/admin/agenda' },
    { label: 'Visitas atrasadas', value: o.overdueVisits, icon: 'lucide:calendar-x', to: '/admin/agenda', tone: o.overdueVisits ? 'danger' : '' },
    { label: 'Contratos vencendo em 30 dias', value: o.contractsExpiring30d, icon: 'lucide:file-clock', to: '/admin/contratos', tone: o.contractsExpiring30d ? 'warning' : '' },
    { label: 'Contratos sem visita (±90 dias)', value: o.contractsWithoutVisit, icon: 'lucide:file-warning', to: '/admin/contratos', tone: o.contractsWithoutVisit ? 'warning' : '' },
    { label: 'Tempo médio de resolução (90 dias)', text: o.avgResolutionHours === null ? '—' : `${o.avgResolutionHours.toLocaleString('pt-BR')} h`, icon: 'lucide:timer' },
  ]
})
const sections = computed(() => [
  { title: '', items: cards.value },
  ...(opCards.value.length ? [{ title: 'Operação', items: opCards.value }] : []),
])
</script>

<template>
  <div>
    <AppPageHeader title="Visão geral" description="Indicadores calculados em tempo real a partir do banco." />
    <AppFormAlert v-if="error">
      Não foi possível carregar os indicadores.
      <button class="ml-1 font-medium underline" @click="() => refresh()">Tentar novamente</button>
    </AppFormAlert>
    <section v-for="section in sections" :key="section.title" class="mb-8">
      <h2 v-if="section.title" class="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {{ section.title }}
      </h2>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <component
          :is="card.to ? NuxtLink : 'div'"
          v-for="card in section.items"
          :key="card.label"
          :to="card.to"
          class="rounded-xl border bg-card p-5 shadow-sm transition-shadow"
          :class="[card.to && 'hover:shadow-md', card.tone === 'danger' && 'border-red-200', card.tone === 'warning' && 'border-amber-200']"
        >
          <div class="flex items-start justify-between">
            <p class="text-sm text-muted-foreground">
              {{ card.label }}
            </p>
            <Icon :name="card.icon" class="size-5" :class="card.tone === 'danger' ? 'text-brand-red' : 'text-brand-blue'" />
          </div>
          <Skeleton v-if="status === 'pending'" class="mt-3 h-8 w-20" />
          <p v-else class="mt-2 text-3xl font-semibold tabular-nums">
            {{ card.text ?? (card.value ?? 0).toLocaleString('pt-BR') }}
          </p>
        </component>
      </div>
    </section>
  </div>
</template>
