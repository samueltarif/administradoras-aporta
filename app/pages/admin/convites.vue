<script setup lang="ts">
import { toast } from 'vue-sonner'
import { z } from 'zod'

definePageMeta({ layout: 'admin', middleware: ['owner'] })
useHead({ title: 'Convites · Painel A Porta Móvel' })

interface Company { id: string, trade_name: string }
interface Customer { id: string, trade_name: string }
type Role = 'syndic' | 'porter' | 'representative'
const emailOk = (v: string) => z.email().safeParse(v.trim()).success

const { q, page, data, loading, error } = useAdminList<Company>('/api/admin/management-companies', { active: 'true', pageSize: '20' })

const emails = reactive<Record<string, string>>({})
const done = reactive<Record<string, string>>({})
const busy = reactive<Record<string, boolean>>({})
const customerRole = ref<Role>('syndic')
const open = reactive<Record<string, boolean>>({})
const kids = reactive<Record<string, Customer[] | undefined>>({})
const sending = ref(false)

async function toggle(id: string) {
  open[id] = !open[id]
  if (open[id] && !kids[id]) {
    try { kids[id] = (await api<{ items: Customer[] }>(`/api/admin/customers?management=${id}&pageSize=100`)).items }
    catch (e) { toast.error(apiErrorMessage(e)); open[id] = false }
  }
}

// Cada linha tem uma chave "m:<id>" (administradora) ou "c:<id>" (cliente).
function item(key: string, name: string) {
  const [kind, id] = key.split(':') as ['m' | 'c', string]
  return {
    email: (emails[key] ?? '').trim().toLowerCase(),
    full_name: name.length >= 3 ? name : `${name} (contato)`,
    membership: kind === 'm'
      ? { scope: 'management' as const, role: 'manager' as const, target_id: id }
      : { scope: 'customer' as const, role: customerRole.value, target_id: id },
  }
}
const names = computed(() => {
  const m: Record<string, string> = {}
  for (const c of data.value?.items ?? []) m[`m:${c.id}`] = c.trade_name
  for (const list of Object.values(kids)) for (const c of list ?? []) m[`c:${c.id}`] = c.trade_name
  return m
})
const pending = computed(() => Object.keys(emails).filter(k => emailOk(emails[k] ?? '') && !done[k] && names.value[k]))

function apply(key: string, r: { ok: boolean, emailSent?: boolean, error?: string }) {
  if (r.ok) { done[key] = r.emailSent ? 'Convite enviado' : 'Acesso concedido'; emails[key] = '' }
}

async function sendOne(key: string) {
  if (!emailOk(emails[key] ?? '')) { toast.error('Informe um e-mail válido.'); return }
  busy[key] = true
  try { const r = await api<{ emailSent: boolean }>('/api/admin/users/invite', { method: 'POST', body: item(key, names.value[key] ?? '') }); apply(key, { ok: true, emailSent: r.emailSent }); toast.success('Convite enviado.') }
  catch (e) { toast.error(apiErrorMessage(e)) }
  finally { busy[key] = false }
}

async function sendBulk() {
  const keys = pending.value.slice(0, 50)
  if (!keys.length || !confirm(`Enviar ${keys.length} convite(s) agora?`)) return
  sending.value = true
  try {
    const res = await api<{ results: { email: string, ok: boolean, emailSent?: boolean, error?: string }[], sent: number, failed: number }>('/api/admin/users/invite-bulk', { method: 'POST', body: { items: keys.map(k => item(k, names.value[k] ?? '')) } })
    keys.forEach((k, i) => { if (res.results[i]) apply(k, res.results[i]) })
    const firstError = res.results.find(r => !r.ok)?.error
    if (res.failed) toast.warning(`${res.sent} enviado(s), ${res.failed} com problema. ${firstError ?? ''}`)
    else toast.success(`${res.sent} convite(s) enviado(s).`)
  }
  catch (e) { toast.error(apiErrorMessage(e)) }
  finally { sending.value = false }
}
</script>

<template>
  <div>
    <AppPageHeader title="Convites" description="Convide administradoras e os clientes de cada uma. Digite o e-mail na linha e envie um a um ou todos de uma vez.">
      <template #actions>
        <NativeSelect v-model="customerRole" class="w-52" aria-label="Papel dos clientes">
          <option value="syndic">Clientes como Síndico(a)</option>
          <option value="representative">Clientes como Responsável</option>
          <option value="porter">Clientes como Porteiro(a)</option>
        </NativeSelect>
        <Button :disabled="!pending.length || sending" @click="sendBulk">
          <Icon name="lucide:send" /> {{ sending ? 'Enviando…' : `Enviar ${pending.length} convite(s)` }}
        </Button>
      </template>
    </AppPageHeader>
    <p class="mb-3 text-xs text-muted-foreground">
      Os cadastros não têm e-mail guardado, então o e-mail é digitado aqui. Máximo de 50 por envio; o Supabase limita o total de e-mails por hora.
    </p>
    <Card class="gap-0 py-0">
      <div class="relative border-b p-3">
        <Icon name="lucide:search" class="absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input v-model="q" placeholder="Buscar administradora" class="pl-9" aria-label="Buscar" />
      </div>
      <AppFormAlert v-if="error" class="m-3">{{ apiErrorMessage(error) }}</AppFormAlert>
      <div v-else-if="loading && !data" class="space-y-2 p-3"><Skeleton v-for="i in 6" :key="i" class="h-10 w-full" /></div>
      <AppEmptyState v-else-if="!data?.items.length" title="Nenhuma administradora encontrada" description="Ajuste a busca." icon="lucide:briefcase-business" />
      <ul v-else class="divide-y" :class="loading && 'opacity-60'">
        <li v-for="c in data.items" :key="c.id" class="p-3">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button type="button" class="flex flex-1 items-center gap-2 text-left font-medium text-brand-blue" :aria-expanded="!!open[c.id]" @click="toggle(c.id)">
              <Icon :name="open[c.id] ? 'lucide:chevron-down' : 'lucide:chevron-right'" class="size-4" /> {{ c.trade_name }}
            </button>
            <Badge v-if="done[`m:${c.id}`]" variant="success">{{ done[`m:${c.id}`] }}</Badge>
            <template v-else>
              <Input v-model="emails[`m:${c.id}`]" type="email" placeholder="e-mail da administradora" class="sm:w-72" :aria-label="`E-mail de ${c.trade_name}`" />
              <Button size="sm" variant="outline" :disabled="busy[`m:${c.id}`]" @click="sendOne(`m:${c.id}`)">Convidar</Button>
            </template>
          </div>
          <ul v-if="open[c.id]" class="mt-2 space-y-2 border-l-2 pl-4">
            <li v-if="!kids[c.id]"><Skeleton class="h-8 w-full" /></li>
            <li v-else-if="!kids[c.id]!.length" class="text-sm text-muted-foreground">Nenhum cliente vinculado.</li>
            <li v-for="k in kids[c.id]" :key="k.id" class="flex flex-col gap-2 sm:flex-row sm:items-center">
              <span class="flex-1 text-sm">{{ k.trade_name }}</span>
              <Badge v-if="done[`c:${k.id}`]" variant="success">{{ done[`c:${k.id}`] }}</Badge>
              <template v-else>
                <Input v-model="emails[`c:${k.id}`]" type="email" placeholder="e-mail do cliente" class="sm:w-72" :aria-label="`E-mail de ${k.trade_name}`" />
                <Button size="sm" variant="outline" :disabled="busy[`c:${k.id}`]" @click="sendOne(`c:${k.id}`)">Convidar</Button>
              </template>
            </li>
          </ul>
        </li>
      </ul>
      <AppPagination v-if="data?.total" v-model:page="page" :page-size="data.pageSize" :total="data.total" />
    </Card>
  </div>
</template>
