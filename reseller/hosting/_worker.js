// متاجر الزبائن على *.razq.store: ملفات المتجر + أربع دوال وصور المنتجات فقط.
// الزبون لا يرى عنوان المشروع ولا المفتاح. __ANON__ يملؤه pack.mjs.
const UP = 'https://slrhxeozdadonarkclba.supabase.co'
const KEY = '__ANON__'
const RPC = /^\/api\/rest\/v1\/rpc\/(reseller_store|reseller_store_products|reseller_store_own|reseller_checkout)$/
const IMG = /^\/api\/storage\/v1\/object\/public\/(product-images|reseller-logos|reseller-products|merchant-products)\/(?!.*%(2e|2f|5c))[^\\]+$/i

const no = () => new Response('{"message":"not found"}', { status: 404, headers: { 'content-type': 'application/json' } })

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const p = url.pathname
    if (p !== '/api' && !p.startsWith('/api/')) return env.ASSETS.fetch(req)

    if (req.method === 'POST' && RPC.test(p)) {
      const r = await fetch(UP + p.slice(4), {
        method: 'POST',
        headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
        body: await req.text(),
      })
      const body = (await r.text()).replaceAll(`${UP}/storage/`, '/api/storage/')
      return new Response(body, { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
    }

    if (req.method === 'GET' && IMG.test(p)) {
      const r = await fetch(UP + p.slice(4) + url.search)
      if (!r.ok) return no()
      return new Response(r.body, {
        headers: {
          'content-type': r.headers.get('content-type') || 'image/jpeg',
          'cache-control': 'public, max-age=604800',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; sandbox",
        },
      })
    }

    return no()
  },
}
