import type { H3Event } from 'h3'
import { serverSupabaseServiceRole } from '#supabase/server'
import { PRIORITY_LABEL, STATUS_LABEL } from '#shared/domain/labels'

// Avisos por e-mail via Resend (mesmo domínio e padrão do site aportamovel.com.br).
// Sem NUXT_RESEND_API_KEY nada é enviado e nada quebra. Falha de envio nunca derruba a ação do usuário.
const DEFAULT_FROM = 'A Porta Móvel <avisos@aportamovel.com.br>'

interface TicketRow {
  id: string, number: number, title: string, status: string, priority: string, created_by: string
  customers: { trade_name: string } | null
}
export interface TicketNotice {
  ticketId: string
  kind: 'created' | 'status' | 'message'
  /** Quem fez a ação: ele nunca recebe o próprio aviso. */
  actor: { userId: string, isStaff: boolean }
  /** Texto da mensagem pública (kind = message). */
  text?: string
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c] ?? c)

function parseEmails(raw: string): string[] {
  return [...new Set(raw.split(/[,;\s]+/).map(e => e.trim().toLowerCase()).filter(e => e.includes('@')))]
}

function layout(title: string, rows: [string, string][], note: string | undefined, url: string, cta: string) {
  const items = rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#475569;font-size:13px;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;font-size:14px;color:#0f172a">${esc(v)}</td></tr>`).join('')
  const noteHtml = note
    ? `<p style="margin:16px 0 0;padding:12px;background:#F1F5F9;border-radius:8px;font-size:14px;color:#0f172a;white-space:pre-wrap">${esc(note)}</p>`
    : ''
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F1F5F9;font-family:Inter,Arial,sans-serif">`
    + `<div style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden">`
    + `<div style="background:#043164;color:#fff;padding:16px 24px;font-size:16px;font-weight:600">A Porta Móvel · Portal</div>`
    + `<div style="padding:24px"><h1 style="margin:0 0 16px;font-size:18px;color:#043164">${esc(title)}</h1>`
    + `<table style="border-collapse:collapse">${items}</table>${noteHtml}`
    + `<p style="margin:24px 0 0"><a href="${esc(url)}" style="display:inline-block;background:#057A31;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600">${esc(cta)}</a></p>`
    + `</div></div></body></html>`
}

async function send(apiKey: string, from: string, to: string[], subject: string, html: string, text: string) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 4000)
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html, text }),
    })
    if (!res.ok) console.error('[mail] Resend respondeu', res.status)
  }
  finally { clearTimeout(timer) }
}

/** Avisa a equipe (quando o cliente age) ou o autor do chamado (quando a equipe age). Nunca lança erro. */
export async function notifyTicket(event: H3Event, notice: TicketNotice): Promise<void> {
  try {
    const cfg = useRuntimeConfig(event)
    if (!cfg.resendApiKey) return
    const admin = serverSupabaseServiceRole(event)
    const { data } = await admin.from('tickets')
      .select('id, number, title, status, priority, created_by, customers(trade_name)').eq('id', notice.ticketId).maybeSingle()
    const t = data as unknown as TicketRow | null
    if (!t) return

    const origin = getRequestURL(event).origin
    let to: string[] = []
    let url = `${origin}/admin/chamados/${t.id}`
    if (notice.actor.isStaff) {
      // Equipe agiu: avisa quem abriu o chamado (a abertura feita pela equipe não gera aviso).
      if (notice.kind === 'created' || notice.actor.userId === t.created_by) return
      const creator = await admin.auth.admin.getUserById(t.created_by)
      const email = creator.data?.user?.email
      if (email) to = [email.toLowerCase()]
      url = `${origin}/portal/chamados/${t.id}`
    }
    else {
      to = parseEmails(cfg.alertEmails)
    }
    if (!to.length) return

    const customer = t.customers?.trade_name ?? 'Cliente'
    const status = STATUS_LABEL[t.status as keyof typeof STATUS_LABEL] ?? t.status
    const priority = PRIORITY_LABEL[t.priority as keyof typeof PRIORITY_LABEL] ?? t.priority
    const urgent = t.priority === 'emergency' ? '[EMERGÊNCIA] ' : ''
    const heading = {
      created: `${urgent}Novo chamado #${t.number}`,
      status: `Chamado #${t.number}: ${status}`,
      message: `Nova mensagem no chamado #${t.number}`,
    }[notice.kind]
    const subject = notice.kind === 'created' ? `${heading} — ${customer}` : heading
    const note = notice.kind === 'message' ? (notice.text ?? '').slice(0, 600) : undefined
    const rows: [string, string][] = [
      ['Cliente', customer], ['Chamado', `#${t.number} — ${t.title}`], ['Prioridade', priority], ['Situação', status],
    ]
    const html = layout(heading, rows, note, url, 'Abrir chamado')
    const text = [heading, ...rows.map(([k, v]) => `${k}: ${v}`), note ? `\n${note}` : '', `\nAbrir: ${url}`].join('\n')
    await send(cfg.resendApiKey, cfg.mailFrom || DEFAULT_FROM, to, subject, html, text)
  }
  catch (e) {
    console.error('[mail] aviso não enviado:', e instanceof Error ? e.name : 'erro')
  }
}
