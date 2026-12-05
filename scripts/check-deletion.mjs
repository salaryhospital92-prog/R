// فحص reseller_request_deletion على القاعدة الحيّة داخل معاملة تُلغى دائماً (لا يتغيّر شيء)
//   node scripts/check-deletion.mjs
import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import pg from 'pg'

const root = new URL('../', import.meta.url)
const local = new URL('.db.local', root)
if (existsSync(local)) for (const l of readFileSync(local, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2] }
const ref = process.env.PGREF ?? JSON.parse(readFileSync(new URL('supabase/.temp/linked-project.json', root), 'utf8')).ref
const c = new pg.Client({ host: process.env.PGHOST ?? 'aws-0-eu-central-1.pooler.supabase.com', port: 5432, user: `postgres.${ref}`, password: process.env.PGPASS, database: 'postgres', ssl: { rejectUnauthorized: false } })

await c.connect()
try {
  await c.query('begin')
  const { rows: [s] } = await c.query(`select id, owner_id from public.reseller_stores where status <> 'suspended' order by created_at limit 1`)
  assert.ok(s, 'لا متجر للتجربة')
  await c.query(`select set_config('request.jwt.claims', $1, true), set_config('role', 'authenticated', true)`, [JSON.stringify({ sub: s.owner_id, role: 'authenticated' })])
  const { rows: [r] } = await c.query('select public.reseller_request_deletion() r')
  assert.equal(r.r.status, 'requested')
  await c.query('select public.reseller_request_deletion()')            // مرة ثانية: بلا خطأ
  const { rows: [st] } = await c.query('select status, status_reason from public.reseller_stores where id = $1', [s.id])
  assert.equal(st.status, 'suspended')
  const { rows: d } = await c.query('select store_id from public.reseller_deletion_requests')   // المستخدم يرى طلبه فقط
  assert.equal(d.length, 1); assert.equal(d[0].store_id, s.id)
  console.log('✔ reseller_request_deletion: يوقف المتجر، يسجّل الطلب مرة واحدة، والسياسة تُظهر طلب صاحبه فقط (أُلغي كل شيء)')
} finally {
  await c.query('rollback').catch(() => {})
  await c.end()
}
