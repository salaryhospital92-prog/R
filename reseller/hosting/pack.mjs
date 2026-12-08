// يبني متجر الزبون وحده ويحزمه لـ Cloudflare Pages (مشروع razq-shop).
// الاستعمال من reseller/:  node hosting/pack.mjs <ملف .env فيه VITE_SUPABASE_ANON_KEY>
import { execSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import assert from 'node:assert'

const key = readFileSync(process.argv[2], 'utf8').match(/^VITE_SUPABASE_ANON_KEY=["']?([^\r\n"']+)/m)?.[1]
assert(key, 'لا مفتاح anon')
const env = { ...process.env, VITE_ROOT_DOMAIN: 'razq.store' }
// وضع shop لا يقرأ .env.live.local، فيبقى العنوان origin/api
execSync('npx vite build --mode shop --outDir hosting/.build --emptyOutDir', { env, stdio: 'inherit' })

const out = 'hosting/.out'
rmSync(out, { recursive: true, force: true })
mkdirSync(`${out}/assets`, { recursive: true })
const html = readFileSync('hosting/.build/index.html', 'utf8')
cpSync('hosting/.build/index.html', `${out}/index.html`)
for (const [, f] of html.matchAll(/"\/(assets\/[^"]+)"/g)) {
  const text = readFileSync(`hosting/.build/${f}`, 'utf8')
  assert(!/slrhxeozdadonarkclba|eyJhbGciOi|رزق|الرفاعي/.test(text), `تسريب في ${f}`)
  cpSync(`hosting/.build/${f}`, `${out}/${f}`)
}
writeFileSync(`${out}/_worker.js`, readFileSync('hosting/_worker.js', 'utf8').replace("'__ANON__'", JSON.stringify(key)))
writeFileSync(`${out}/_routes.json`, JSON.stringify({ version: 1, include: ['/*'], exclude: ['/assets/*'] }))
writeFileSync(`${out}/_headers`, '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n')

rmSync('hosting/razq-shop.zip', { force: true })
// tar الخاص بويندوز يكتب zip بمسارات / (Compress-Archive يكتب \ فيكسر Pages)
execSync(`"${process.env.SystemRoot}\\System32\\tar.exe" -a -c -f ../razq-shop.zip *`, { cwd: out, stdio: 'inherit', shell: 'cmd.exe' })
