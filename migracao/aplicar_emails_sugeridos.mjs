// Grava e-mails do sistema antigo como CONTATO SUGERIDO (coluna email do cadastro). Não cria login nem convite.
// Só mexe em cadastros com e-mail vazio e só quando código legado E nome conferem.
// Uso:  node migracao/aplicar_emails_sugeridos.mjs            (simulação, não grava)
//       node migracao/aplicar_emails_sugeridos.mjs --apply    (grava)
import { readFileSync } from 'node:fs'
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'

dotenv.config({ path: '.env' })
const apply = process.argv.includes('--apply')
const items = JSON.parse(readFileSync('migracao/private_export/emails_sugeridos.json', 'utf8'))
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const table = { adm: 'management_companies', cli: 'customers' }
const stat = { gravados: 0, ja_tinha_email: 0, nome_diferente: 0, nao_encontrado: 0, erro: 0 }

for (const it of items) {
  const t = table[it.kind]
  const { data, error } = await db.from(t).select('id, trade_name, email').eq('legacy_code', it.legacy_code).maybeSingle()
  if (error) { stat.erro++; continue }
  if (!data) { stat.nao_encontrado++; continue }
  if (data.trade_name !== it.trade_name) { stat.nome_diferente++; continue }
  if (data.email) { stat.ja_tinha_email++; continue }
  if (apply) {
    const { error: e2 } = await db.from(t).update({ email: it.email }).eq('id', data.id).is('email', null)
    if (e2) { stat.erro++; continue }
  }
  stat.gravados++
}
console.log(apply ? 'GRAVADO' : 'SIMULAÇÃO (nada foi gravado)', stat)
