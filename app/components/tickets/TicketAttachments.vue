<script setup lang="ts">
import { toast } from 'vue-sonner'
import type { TicketDetail } from './types'

const props = defineProps<{ ticketId: string, items: TicketDetail['attachments'], names: Record<string, string>, isStaff: boolean, canUpload: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const uploading = ref(false)
const internal = ref(false)
const description = ref('')
const phase = ref<'before' | 'after' | 'other'>('other')
const PHASE_LABEL = { before: 'Antes', after: 'Depois', other: '' } as const
const size = (n: number | null) => (n ? `${(n / 1024 / 1024).toFixed(n > 1048576 ? 1 : 2)} MB` : '')
const fmt = (d: string) => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  uploading.value = true
  try {
    await uploadTicketAttachment(props.ticketId, file, internal.value ? 'internal' : 'public', { description: description.value.trim() || undefined, phase: phase.value })
    toast.success('Anexo enviado.')
    description.value = ''
    phase.value = 'other'
    emit('changed')
  }
  catch (err) { toast.error(apiErrorMessage(err)) }
  finally { uploading.value = false; input.value = '' }
}
</script>

<template>
  <div class="space-y-3">
    <ul v-if="items.length" class="divide-y rounded-lg border">
      <li v-for="a in items" :key="a.id" class="space-y-1 px-3 py-2 text-sm">
        <div class="flex items-center gap-3">
          <Icon :name="a.mime_type === 'application/pdf' ? 'lucide:file-text' : a.mime_type?.startsWith('video/') ? 'lucide:video' : 'lucide:image'" class="size-4 text-brand-blue" />
          <a :href="`/api/attachments/${a.id}`" target="_blank" rel="noopener" class="min-w-0 flex-1 truncate font-medium text-brand-blue hover:underline">{{ a.file_name }}</a>
          <Badge v-if="PHASE_LABEL[a.phase]" variant="info">{{ PHASE_LABEL[a.phase] }}</Badge>
          <Badge v-if="a.visibility === 'internal'" variant="warning">Interno</Badge>
          <span class="text-xs text-muted-foreground">{{ size(a.size_bytes) }}</span>
        </div>
        <p v-if="a.description" class="pl-7 whitespace-pre-line">{{ a.description }}</p>
        <p class="pl-7 text-xs text-muted-foreground">Enviado por {{ names[a.uploaded_by] ?? 'Usuário' }} · {{ fmt(a.created_at) }}</p>
      </li>
    </ul>
    <p v-else class="text-sm text-muted-foreground">Nenhum anexo.</p>
    <div v-if="canUpload" class="space-y-2 rounded-lg border bg-muted/40 p-3">
      <Input v-model="description" maxlength="500" placeholder="Do que se trata este anexo? (opcional)" aria-label="Descrição do anexo" />
      <div class="flex flex-wrap items-center gap-3">
        <NativeSelect v-model="phase" class="w-40" aria-label="Momento">
          <option value="other">Anexo geral</option>
          <option value="before">Antes do serviço</option>
          <option value="after">Depois do serviço</option>
        </NativeSelect>
        <label class="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm font-medium hover:bg-accent" :class="uploading && 'pointer-events-none opacity-60'">
          <Icon :name="uploading ? 'lucide:loader-circle' : 'lucide:paperclip'" :class="uploading && 'animate-spin'" class="size-4" />
          {{ uploading ? 'Enviando…' : 'Anexar foto, vídeo ou PDF' }}
          <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/quicktime,video/webm" @change="upload">
        </label>
        <label v-if="isStaff" class="flex items-center gap-2 text-xs text-muted-foreground">
          <input v-model="internal" type="checkbox" class="size-4"> Anexo interno (só equipe)
        </label>
      </div>
    </div>
  </div>
</template>
