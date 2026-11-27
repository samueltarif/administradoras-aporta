/** Envia um arquivo ao R2 em 3 passos: pede o link, envia direto ao R2 e confirma no portal. */
export async function uploadTicketAttachment(ticketId: string, file: File, visibility: 'public' | 'internal' = 'public', extra: { description?: string, phase?: 'before' | 'after' | 'other' } = {}) {
  const meta = { file_name: file.name, mime_type: file.type, size_bytes: file.size }
  const signed = await api<{ key: string, url: string, headers: Record<string, string> }>(
    `/api/tickets/${ticketId}/attachments/presign`, { method: 'POST', body: meta })
  const put = await fetch(signed.url, { method: 'PUT', headers: signed.headers, body: file })
  if (!put.ok) throw new Error('Falha ao enviar o arquivo. Tente novamente.')
  return api(`/api/tickets/${ticketId}/attachments`, { method: 'POST', body: { ...meta, key: signed.key, visibility, ...extra } })
}
